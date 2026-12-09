import "server-only";
import { billing, plans, referrals as referralConfig, type BillingInterval, type PaidPlanId, type PlanId } from "@/config/plans";
import { asService, type Db } from "@/lib/db";
import { sendEmail } from "@/lib/email";

/**
 * Billing webhooks (BUILD_PROMPT 9.3). Stripe events, or the mock provider's events in the same shape,
 * go through `handleBillingEvent`. The event id is recorded in the same transaction as its effects, so a
 * replayed event changes nothing and a failed attempt leaves nothing behind for Stripe's retry.
 */

/** The parts of a Stripe event this app reads. Stripe.Event satisfies it. */
export interface BillingEvent {
  id: string;
  type: string;
  created: number;
  data: { object: unknown };
}

export interface PriceLike {
  id: string;
  lookup_key?: string | null;
  metadata?: Record<string, string> | null;
}

export interface SubscriptionLike {
  id: string;
  customer: string | { id: string };
  status: string;
  metadata?: Record<string, string> | null;
  items: { data: { price: PriceLike; current_period_end?: number | null }[] };
  current_period_end?: number | null;
  trial_end?: number | null;
  cancel_at_period_end?: boolean | null;
  canceled_at?: number | null;
}

interface CheckoutSessionLike {
  id: string;
  customer: string | { id: string } | null;
  client_reference_id: string | null;
  metadata?: Record<string, string> | null;
}

interface InvoiceLike {
  id: string;
  customer: string | { id: string } | null;
  amount_paid?: number;
  attempt_count?: number;
  subscription?: string | null;
  parent?: { subscription_details?: { subscription?: string | { id: string } | null } | null } | null;
}

export { handledEventTypes } from "./event-types";

export interface HandleResult {
  duplicate: boolean;
  handled: boolean;
  userId: string | null;
  plan: PlanId | null;
}

const idOf = (x: string | { id: string } | null | undefined) => (typeof x === "string" ? x : (x?.id ?? null));
const ts = (sec: number | null | undefined) => (sec ? new Date(sec * 1000) : null);

const subscriptionStatuses = new Set(["trialing", "active", "past_due", "unpaid", "canceled", "incomplete", "incomplete_expired", "paused"]);

/** Which plan and interval a Stripe price stands for: by lookup key, then by metadata. */
export function priceToPlan(price: PriceLike): { plan: PaidPlanId; interval: BillingInterval; founding: boolean } | null {
  const k = billing.lookupKeys;
  switch (price.lookup_key) {
    case k.pro_month:
      return { plan: "pro", interval: "month", founding: false };
    case k.pro_year:
      return { plan: "pro", interval: "year", founding: false };
    case k.pro_founding:
      return { plan: "pro", interval: "year", founding: true };
    case k.elite_month:
      return { plan: "elite", interval: "month", founding: false };
    case k.elite_year:
      return { plan: "elite", interval: "year", founding: false };
  }
  const m = price.metadata;
  if (m?.plan && (m.plan === "pro" || m.plan === "elite") && (m.interval === "month" || m.interval === "year")) {
    return { plan: m.plan, interval: m.interval, founding: m.founding === "true" };
  }
  return null;
}

async function userForCustomer(c: Db, customerId: string | null, metadataUserId?: string | null): Promise<string | null> {
  if (metadataUserId && /^[0-9a-f-]{36}$/.test(metadataUserId)) {
    const ok = await c.query("select 1 from public.profiles where id = $1", [metadataUserId]);
    if (ok.rowCount) return metadataUserId;
  }
  if (!customerId) return null;
  const r = await c.query<{ user_id: string }>("select user_id from public.billing_customers where customer_id = $1", [customerId]);
  return r.rows[0]?.user_id ?? null;
}

async function refreshPlan(c: Db, userId: string): Promise<PlanId> {
  const { rows } = await c.query<{ plan: PlanId }>("update public.profiles set plan = public.effective_plan(id) where id = $1 returning plan", [userId]);
  return rows[0]?.plan ?? "free";
}

async function upsertSubscription(c: Db, sub: SubscriptionLike, eventAt: Date, deleted: boolean): Promise<string | null> {
  const customerId = idOf(sub.customer);
  const userId = await userForCustomer(c, customerId, sub.metadata?.user_id);
  if (!userId || !customerId) return null;
  const item = sub.items.data[0];
  const mapped = item ? priceToPlan(item.price) : null;
  if (!mapped) throw new Error(`Unknown price on subscription ${sub.id}`);
  const status = deleted ? "canceled" : subscriptionStatuses.has(sub.status) ? sub.status : "incomplete";
  const periodEnd = ts(item.current_period_end ?? sub.current_period_end);
  await c.query(
    "insert into public.billing_customers (user_id, customer_id) values ($1, $2) on conflict (user_id) do nothing",
    [userId, customerId],
  );
  // Only apply changes newer than what we have: Stripe can deliver events out of order.
  await c.query(
    `insert into public.subscriptions (id, user_id, customer_id, plan, interval, status, price_id, lookup_key, founding, trial_end, current_period_end,
       cancel_at_period_end, canceled_at, grace_until, last_event_at)
     values ($1, $2, $3, $4, $5, $6, $7, $14, $8, $9, $10, $11, $12, null, $13)
     on conflict (id) do update set
       plan = excluded.plan, interval = excluded.interval, status = excluded.status, price_id = excluded.price_id, lookup_key = excluded.lookup_key,
       founding = public.subscriptions.founding or excluded.founding, trial_end = excluded.trial_end, current_period_end = excluded.current_period_end,
       cancel_at_period_end = excluded.cancel_at_period_end, canceled_at = excluded.canceled_at,
       grace_until = case when excluded.status in ('active', 'trialing', 'canceled') then null else public.subscriptions.grace_until end,
       last_event_at = excluded.last_event_at
     where public.subscriptions.last_event_at <= excluded.last_event_at`,
    [
      sub.id,
      userId,
      customerId,
      mapped.plan,
      mapped.interval,
      status,
      item.price.id,
      mapped.founding,
      ts(sub.trial_end),
      periodEnd,
      Boolean(sub.cancel_at_period_end),
      ts(sub.canceled_at),
      eventAt,
      item.price.lookup_key ?? null,
    ],
  );
  return userId;
}

function invoiceSubscription(inv: InvoiceLike): string | null {
  return idOf(inv.parent?.subscription_details?.subscription ?? null) ?? inv.subscription ?? null;
}

export interface RewardHook {
  /** Credit a referrer's Stripe balance. Idempotent by key. Absent in mock mode. */
  creditCustomer?: (customerId: string, amountCents: number, idempotencyKey: string) => Promise<void>;
}

async function rewardReferral(c: Db, refereeId: string, hook: RewardHook): Promise<void> {
  const ref = (
    await c.query<{ referrer_id: string }>(
      "update public.referrals set status = 'rewarded', rewarded_at = now() where referee_id = $1 and status = 'signed_up' returning referrer_id",
      [refereeId],
    )
  ).rows[0];
  if (!ref) return;
  const amount = Math.round(plans.pro.monthly * 100) * referralConfig.rewardMonths;
  const credit = await c.query<{ id: string }>(
    `insert into public.billing_credits (user_id, source, referral_id, months, amount_cents)
     values ($1, 'referral_referrer', $2, $3, $4) on conflict do nothing returning id`,
    [ref.referrer_id, refereeId, referralConfig.rewardMonths, amount],
  );
  if (!credit.rows[0]) return;
  const customer = (await c.query<{ customer_id: string }>("select customer_id from public.billing_customers where user_id = $1", [ref.referrer_id])).rows[0];
  if (customer && hook.creditCustomer) {
    await hook.creditCustomer(customer.customer_id, amount, `referral-${refereeId}`);
    await c.query("update public.billing_credits set applied = true where id = $1", [credit.rows[0].id]);
  }
}

async function emailFor(c: Db, userId: string): Promise<string | null> {
  return (await c.query<{ email: string }>("select email from auth.users where id = $1", [userId])).rows[0]?.email ?? null;
}

export async function handleBillingEvent(event: BillingEvent, hook: RewardHook = {}): Promise<HandleResult> {
  const eventAt = new Date(event.created * 1000);
  let dunning: { to: string; graceUntil: Date } | null = null;
  const result = await asService(async (c): Promise<HandleResult> => {
    const inserted = await c.query(
      "insert into public.webhook_events (id, type, event_created_at) values ($1, $2, $3) on conflict (id) do nothing returning id",
      [event.id, event.type, eventAt],
    );
    if (!inserted.rowCount) return { duplicate: true, handled: false, userId: null, plan: null };

    let userId: string | null = null;
    switch (event.type) {
      case "checkout.session.completed": {
        const s = event.data.object as CheckoutSessionLike;
        const customerId = idOf(s.customer);
        userId = await userForCustomer(c, customerId, s.client_reference_id);
        if (userId && customerId) {
          await c.query("insert into public.billing_customers (user_id, customer_id) values ($1, $2) on conflict (user_id) do nothing", [userId, customerId]);
        }
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        userId = await upsertSubscription(c, event.data.object as SubscriptionLike, eventAt, event.type === "customer.subscription.deleted");
        break;
      case "invoice.paid": {
        const inv = event.data.object as InvoiceLike;
        const subId = invoiceSubscription(inv);
        userId = await userForCustomer(c, idOf(inv.customer));
        if (subId) {
          await c.query(
            "update public.subscriptions set grace_until = null, status = case when status in ('past_due', 'unpaid') then 'active' else status end where id = $1",
            [subId],
          );
        }
        if (userId && (inv.amount_paid ?? 0) > 0) await rewardReferral(c, userId, hook);
        break;
      }
      case "invoice.payment_failed": {
        const inv = event.data.object as InvoiceLike;
        const subId = invoiceSubscription(inv);
        userId = await userForCustomer(c, idOf(inv.customer));
        if (subId) {
          const grace = new Date(eventAt.getTime() + billing.graceDays * 86_400_000);
          const upd = await c.query<{ grace_until: Date }>(
            `update public.subscriptions set status = case when status = 'canceled' then status else 'past_due' end,
               grace_until = coalesce(grace_until, $2) where id = $1 returning grace_until`,
            [subId, grace],
          );
          const to = userId ? await emailFor(c, userId) : null;
          if (to && upd.rows[0]) dunning = { to, graceUntil: upd.rows[0].grace_until };
        }
        break;
      }
      default:
        return { duplicate: false, handled: false, userId: null, plan: null };
    }
    const plan = userId ? await refreshPlan(c, userId) : null;
    await c.query("update public.webhook_events set summary = $2 where id = $1", [event.id, { userId, plan }]);
    return { duplicate: false, handled: true, userId, plan };
  });

  // Dunning email after the commit, so a mail failure can't roll back the state change.
  const d = dunning as { to: string; graceUntil: Date } | null;
  if (d) {
    await sendEmail({
      to: d.to,
      subject: "Your SHOCKWIRE payment didn't go through",
      text: `We couldn't take your last payment. Your plan stays on until ${d.graceUntil.toUTCString()} while we retry. Update your card in Settings, Subscription, to keep it.`,
    }).catch(() => false);
  }
  return result;
}

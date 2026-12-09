import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { billing, plans, type BillingInterval, type PaidPlanId } from "@/config/plans";
import { asService } from "@/lib/db";
import { BillingError, type CheckoutPlan } from "./checkout";
import { handleBillingEvent, priceToPlan, type BillingEvent, type SubscriptionLike } from "./events";

/**
 * Test-mode billing without Stripe keys. It plays Stripe's part: checkout and portal pages on this site
 * emit the same events, in the same shape, through the same webhook handler. Never available in a
 * production build unless E2E or BILLING_MOCK=1 is set, so nobody can upgrade for free.
 */
export function mockBillingEnabled(): boolean {
  if (process.env.STRIPE_SECRET_KEY) return false;
  return process.env.NODE_ENV !== "production" || Boolean(process.env.E2E) || process.env.BILLING_MOCK === "1";
}

const DAY = 86_400;
const secret = () => process.env.AUTH_SECRET || "shockwire-dev-secret-not-for-production-use-0000";
const sign = (body: string) => createHmac("sha256", secret()).update(body).digest("base64url");

export function mockCheckoutToken(p: CheckoutPlan): string {
  const body = Buffer.from(JSON.stringify({ ...p, exp: Date.now() + 30 * 60_000 })).toString("base64url");
  return `${body}.${sign(body)}`;
}

export function readMockCheckoutToken(token: string): CheckoutPlan | null {
  const [body, mac] = token.split(".");
  if (!body || !mac) return null;
  const expected = Buffer.from(sign(body));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString()) as CheckoutPlan & { exp: number };
    return p.exp > Date.now() ? p : null;
  } catch {
    return null;
  }
}

const now = () => Math.floor(Date.now() / 1000);
const evt = (type: string, object: unknown): BillingEvent => ({ id: `evt_mock_${randomUUID()}`, type, created: now(), data: { object } });
const price = (lookupKey: string) => ({ id: `price_mock_${lookupKey}`, lookup_key: lookupKey });
const periodSeconds = (interval: BillingInterval) => (interval === "year" ? 365 : 30) * DAY;
const amountCents = (plan: PaidPlanId, interval: BillingInterval, founding: boolean) =>
  Math.round((founding ? 69 : interval === "year" ? plans[plan].annual : plans[plan].monthly) * 100);

function lookupFor(plan: PaidPlanId, interval: BillingInterval, founding: boolean): string {
  const k = billing.lookupKeys;
  if (founding && plan === "pro" && interval === "year") return k.pro_founding;
  return plan === "pro" ? (interval === "year" ? k.pro_year : k.pro_month) : interval === "year" ? k.elite_year : k.elite_month;
}

/** Runs events in order and returns the last result. */
async function emit(events: BillingEvent[]) {
  let last = null;
  for (const e of events) last = await handleBillingEvent(e);
  return { events, last };
}

export async function completeMockCheckout(p: CheckoutPlan, card: "success" | "decline") {
  if (card === "decline") throw new BillingError("Your card was declined. (Test card: nothing was charged.)", 402);
  const existing = await asService(async (c) => (await c.query<{ customer_id: string }>("select customer_id from public.billing_customers where user_id = $1", [p.userId])).rows[0]);
  const customer = existing?.customer_id ?? `cus_mock_${randomUUID().replace(/-/g, "").slice(0, 14)}`;
  const t = now();
  const end = p.trialDays ? t + p.trialDays * DAY : t + periodSeconds(p.interval);
  const sub: SubscriptionLike = {
    id: `sub_mock_${randomUUID().replace(/-/g, "").slice(0, 14)}`,
    customer,
    status: p.trialDays ? "trialing" : "active",
    metadata: { user_id: p.userId, plan: p.plan, interval: p.interval, founding: String(p.founding) },
    items: { data: [{ price: price(p.lookupKey), current_period_end: end }] },
    trial_end: p.trialDays ? end : null,
    cancel_at_period_end: false,
    canceled_at: null,
  };
  return emit([
    evt("checkout.session.completed", { id: `cs_mock_${randomUUID()}`, customer, client_reference_id: p.userId, metadata: sub.metadata }),
    evt("customer.subscription.created", sub),
    evt("invoice.paid", {
      id: `in_mock_${randomUUID()}`,
      customer,
      amount_paid: p.trialDays ? 0 : amountCents(p.plan, p.interval, p.founding),
      parent: { subscription_details: { subscription: sub.id } },
    }),
  ]);
}

interface SubRow {
  id: string;
  customer_id: string;
  plan: PaidPlanId;
  interval: BillingInterval;
  status: string;
  price_id: string;
  lookup_key: string;
  founding: boolean;
  trial_end: Date | null;
  current_period_end: Date | null;
  cancel_at_period_end: boolean;
}

export async function currentSubscription(userId: string): Promise<SubRow | null> {
  return asService(
    async (c) =>
      (
        await c.query<SubRow>(
          "select * from public.subscriptions where user_id = $1 and status <> 'canceled' and status <> 'incomplete_expired' order by updated_at desc limit 1",
          [userId],
        )
      ).rows[0] ?? null,
  );
}

const sec = (d: Date | null) => (d ? Math.floor(d.getTime() / 1000) : null);

function toStripe(row: SubRow, userId: string, over: Partial<SubscriptionLike> = {}, lookupKey?: string): SubscriptionLike {
  const key = lookupKey ?? row.lookup_key;
  return {
    id: row.id,
    customer: row.customer_id,
    status: row.status,
    metadata: { user_id: userId },
    items: { data: [{ price: price(key), current_period_end: sec(row.current_period_end) }] },
    trial_end: sec(row.trial_end),
    cancel_at_period_end: row.cancel_at_period_end,
    canceled_at: null,
    ...over,
  };
}

export type MockPortalAction =
  | { type: "change"; plan: PaidPlanId; interval: BillingInterval }
  | { type: "cancel" }
  | { type: "resume" }
  | { type: "cancel_now" }
  | { type: "fail_payment" }
  | { type: "pay" }
  | { type: "retries_exhausted" };

export async function mockPortalAction(userId: string, action: MockPortalAction) {
  const row = await currentSubscription(userId);
  if (!row) throw new BillingError("There's no subscription to change.", 404);
  const invoice = (paid: boolean) => ({
    id: `in_mock_${randomUUID()}`,
    customer: row.customer_id,
    amount_paid: paid ? amountCents(row.plan, row.interval, row.founding) : 0,
    attempt_count: 1,
    parent: { subscription_details: { subscription: row.id } },
  });
  switch (action.type) {
    case "change": {
      if (action.plan === row.plan && action.interval === row.interval) throw new BillingError("You're already on that plan.");
      // Changing plan leaves the founding price behind for good.
      const key = lookupFor(action.plan, action.interval, false);
      if (!priceToPlan(price(key))) throw new BillingError("That plan isn't available.");
      return emit([evt("customer.subscription.updated", toStripe(row, userId, {}, key))]);
    }
    case "cancel":
      return emit([evt("customer.subscription.updated", toStripe(row, userId, { cancel_at_period_end: true, canceled_at: now() }))]);
    case "resume":
      return emit([evt("customer.subscription.updated", toStripe(row, userId, { cancel_at_period_end: false, canceled_at: null }))]);
    case "cancel_now":
      return emit([evt("customer.subscription.deleted", toStripe(row, userId, { status: "canceled", canceled_at: now() }))]);
    case "fail_payment":
      return emit([evt("invoice.payment_failed", invoice(false)), evt("customer.subscription.updated", toStripe(row, userId, { status: "past_due" }))]);
    case "pay": {
      const end = now() + periodSeconds(row.interval);
      return emit([
        evt("invoice.paid", invoice(true)),
        evt("customer.subscription.updated", toStripe(row, userId, { status: "active", trial_end: null, items: { data: [{ price: price(row.lookup_key), current_period_end: end }] } })),
      ]);
    }
    case "retries_exhausted":
      // Stripe's default after the last retry: cancel the subscription.
      return emit([evt("customer.subscription.deleted", toStripe(row, userId, { status: "canceled", canceled_at: now() }))]);
  }
}

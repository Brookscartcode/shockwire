import "server-only";
import { billing, type BillingInterval, type PaidPlanId, type PlanId } from "@/config/plans";
import type { Session } from "@/lib/auth/session";
import { asService, hasDatabase } from "@/lib/db";
import { BillingError, foundingSeatsLeft, planCheckout } from "./checkout";
import { currentSubscription, mockBillingEnabled, mockCheckoutToken } from "./mock";
import { stripeCancelAll, stripeCheckout, stripePortal } from "./stripe";

export { BillingError } from "./checkout";

/** "stripe" with keys, "mock" (test mode on this site) in development and E2E, otherwise "off". */
export type BillingMode = "stripe" | "mock" | "off";
export function billingMode(): BillingMode {
  if (!hasDatabase()) return "off";
  if (process.env.STRIPE_SECRET_KEY) return "stripe";
  return mockBillingEnabled() ? "mock" : "off";
}

export async function startCheckout(session: Session, plan: PaidPlanId, interval: BillingInterval, origin: string): Promise<string> {
  const mode = billingMode();
  if (mode === "off") throw new BillingError("Subscriptions aren't open on this server yet.", 503);
  const p = await planCheckout({ id: session.userId, email: session.email }, plan, interval);
  if (mode === "stripe") return stripeCheckout(p, origin);
  return `${origin}/billing/mock-checkout?t=${encodeURIComponent(mockCheckoutToken(p))}`;
}

export async function openPortal(session: Session, origin: string): Promise<string> {
  const mode = billingMode();
  if (mode === "off") throw new BillingError("Subscriptions aren't open on this server yet.", 503);
  if (mode === "stripe") {
    const url = await stripePortal(session.userId, origin);
    if (!url) throw new BillingError("You don't have a subscription yet.", 404);
    return url;
  }
  if (!(await currentSubscription(session.userId))) throw new BillingError("You don't have a subscription yet.", 404);
  return `${origin}/billing/mock-portal`;
}

export interface BillingStatus {
  mode: BillingMode;
  plan: PlanId;
  foundingLeft: number;
  subscription: {
    plan: PaidPlanId;
    interval: BillingInterval;
    status: string;
    founding: boolean;
    trialEnd: string | null;
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
    graceUntil: string | null;
  } | null;
  referral: { code: string; signedUp: number; rewarded: number } | null;
}

export async function billingStatus(session: Session | null): Promise<BillingStatus> {
  const mode = billingMode();
  if (mode === "off" && !hasDatabase()) return { mode, plan: "free", foundingLeft: 0, subscription: null, referral: null };
  const foundingLeft = await foundingSeatsLeft();
  if (!session) return { mode, plan: "free", foundingLeft, subscription: null, referral: null };
  return asService(async (c) => {
    const plan = (await c.query<{ plan: PlanId }>("select public.effective_plan($1) as plan", [session.userId])).rows[0].plan;
    const s = (
      await c.query(
        "select * from public.subscriptions where user_id = $1 order by (status in ('active','trialing','past_due','unpaid')) desc, updated_at desc limit 1",
        [session.userId],
      )
    ).rows[0];
    const code = (await c.query<{ referral_code: string }>("select referral_code from public.profiles where id = $1", [session.userId])).rows[0]?.referral_code;
    const refs = (
      await c.query<{ signed_up: number; rewarded: number }>(
        "select count(*)::int as signed_up, count(*) filter (where status = 'rewarded')::int as rewarded from public.referrals where referrer_id = $1",
        [session.userId],
      )
    ).rows[0];
    return {
      mode,
      plan,
      foundingLeft,
      subscription: s
        ? {
            plan: s.plan,
            interval: s.interval,
            status: s.status,
            // On the founding price now (the seat itself stays claimed after a change).
            founding: s.lookup_key === billing.lookupKeys.pro_founding,
            trialEnd: s.trial_end?.toISOString() ?? null,
            currentPeriodEnd: s.current_period_end?.toISOString() ?? null,
            cancelAtPeriodEnd: s.cancel_at_period_end,
            graceUntil: s.grace_until?.toISOString() ?? null,
          }
        : null,
      referral: code ? { code, signedUp: refs.signed_up, rewarded: refs.rewarded } : null,
    };
  });
}

/** The plan to enforce for a request: effective plan for accounts, free for guests. */
export async function planFor(session: Session | null): Promise<PlanId> {
  if (!session || !hasDatabase()) return "free";
  return asService(async (c) => (await c.query<{ plan: PlanId }>("select public.effective_plan($1) as plan", [session.userId])).rows[0].plan);
}

/**
 * Before an account is deleted: cancel its live Stripe subscriptions. The local rows go with the account
 * (on delete cascade). Throws if Stripe can't be reached, so the deletion stops rather than leaving a
 * subscription billing a deleted account.
 */
export async function cancelBillingForDeletion(userId: string): Promise<void> {
  if (billingMode() !== "stripe") return;
  const { rows } = await asService((c) =>
    c.query<{ id: string }>("select id from public.subscriptions where user_id = $1 and status not in ('canceled', 'incomplete_expired')", [userId]),
  );
  await stripeCancelAll(rows.map((r) => r.id));
}

import "server-only";
import { billing, launchOffers, referrals as referralConfig, type BillingInterval, type PaidPlanId } from "@/config/plans";
import { asService } from "@/lib/db";

/**
 * Decides what a checkout offers before any provider is involved: the price (founding seats), the trial
 * (annual plans, or a referred friend's first month), and whether the user already has a live plan.
 */
export interface CheckoutPlan {
  userId: string;
  email: string;
  plan: PaidPlanId;
  interval: BillingInterval;
  lookupKey: string;
  founding: boolean;
  trialDays: number;
  referred: boolean;
}

export class BillingError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export async function foundingSeatsLeft(): Promise<number> {
  const used = await asService(
    async (c) =>
      (await c.query<{ n: number }>("select count(distinct user_id)::int as n from public.subscriptions where founding and status not in ('incomplete', 'incomplete_expired')")).rows[0]
        .n,
  );
  return Math.max(0, launchOffers.foundingMember.seats - used);
}

export async function planCheckout(user: { id: string; email: string }, plan: PaidPlanId, interval: BillingInterval): Promise<CheckoutPlan> {
  return asService(async (c) => {
    const live = await c.query(
      "select 1 from public.subscriptions where user_id = $1 and status in ('active', 'trialing', 'past_due', 'unpaid')",
      [user.id],
    );
    if (live.rowCount) throw new BillingError("You already have a plan. Change it in Settings, Subscription.", 409);
    const subscribedBefore = Boolean((await c.query("select 1 from public.subscriptions where user_id = $1", [user.id])).rowCount);
    const referred = !subscribedBefore && Boolean((await c.query("select 1 from public.referrals where referee_id = $1 and status = 'signed_up'", [user.id])).rowCount);
    const foundingUsed = (
      await c.query<{ n: number }>("select count(distinct user_id)::int as n from public.subscriptions where founding and status not in ('incomplete', 'incomplete_expired')")
    ).rows[0].n;
    const founding = plan === launchOffers.foundingMember.plan && interval === "year" && foundingUsed < launchOffers.foundingMember.seats;
    const k = billing.lookupKeys;
    const lookupKey = founding ? k.pro_founding : plan === "pro" ? (interval === "year" ? k.pro_year : k.pro_month) : interval === "year" ? k.elite_year : k.elite_month;
    // Trials are for first-time subscribers: 7 days on annual plans, a month for a referred friend.
    const trialDays = subscribedBefore ? 0 : referred ? referralConfig.refereeTrialDays : interval === "year" ? launchOffers.trialDays : 0;
    return { userId: user.id, email: user.email, plan, interval, lookupKey, founding, trialDays, referred };
  });
}

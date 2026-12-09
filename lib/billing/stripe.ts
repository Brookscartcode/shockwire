import "server-only";
import Stripe from "stripe";
import { asService } from "@/lib/db";
import type { CheckoutPlan } from "./checkout";
import type { RewardHook } from "./events";

/** Stripe, when STRIPE_SECRET_KEY is set. Test-mode keys (sk_test_…) for everything before launch. */
let client: Stripe | null = null;
export function stripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  client ??= new Stripe(key, { appInfo: { name: "SHOCKWIRE" } });
  return client;
}

const priceCache = new Map<string, { id: string; at: number }>();
async function priceId(lookupKey: string): Promise<string> {
  const hit = priceCache.get(lookupKey);
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.id;
  const { data } = await stripe().prices.list({ lookup_keys: [lookupKey], active: true, limit: 1 });
  if (!data[0]) throw new Error(`No Stripe price with lookup key ${lookupKey}. Run scripts/stripe-setup.ts.`);
  priceCache.set(lookupKey, { id: data[0].id, at: Date.now() });
  return data[0].id;
}

async function customerFor(userId: string, email: string): Promise<string> {
  const existing = await asService(async (c) => (await c.query<{ customer_id: string }>("select customer_id from public.billing_customers where user_id = $1", [userId])).rows[0]);
  if (existing) return existing.customer_id;
  const customer = await stripe().customers.create({ email, metadata: { user_id: userId } }, { idempotencyKey: `customer-${userId}` });
  await asService((c) =>
    c.query("insert into public.billing_customers (user_id, customer_id) values ($1, $2) on conflict (user_id) do nothing", [userId, customer.id]),
  );
  return customer.id;
}

export async function stripeCheckout(p: CheckoutPlan, origin: string): Promise<string> {
  const customer = await customerFor(p.userId, p.email);
  const meta = { user_id: p.userId, plan: p.plan, interval: p.interval, founding: String(p.founding) };
  const session = await stripe().checkout.sessions.create({
    mode: "subscription",
    customer,
    client_reference_id: p.userId,
    line_items: [{ price: await priceId(p.lookupKey), quantity: 1 }],
    subscription_data: { metadata: meta, ...(p.trialDays ? { trial_period_days: p.trialDays } : {}) },
    metadata: meta,
    allow_promotion_codes: true,
    success_url: `${origin}/billing/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/pricing?canceled=1`,
  });
  if (!session.url) throw new Error("Stripe returned no checkout URL");
  return session.url;
}

export async function stripePortal(userId: string, origin: string): Promise<string | null> {
  const row = await asService(async (c) => (await c.query<{ customer_id: string }>("select customer_id from public.billing_customers where user_id = $1", [userId])).rows[0]);
  if (!row) return null;
  const session = await stripe().billingPortal.sessions.create({ customer: row.customer_id, return_url: `${origin}/settings#subscription` });
  return session.url;
}

/** Verifies the Stripe-Signature header. Throws on a bad or stale signature. */
export function verifyStripeEvent(payload: string, signature: string): Stripe.Event {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) throw new Error("STRIPE_WEBHOOK_SECRET is not set");
  return stripe().webhooks.constructEvent(payload, signature, secret);
}

export const stripeRewardHook: RewardHook = {
  async creditCustomer(customerId, amountCents, idempotencyKey) {
    // A negative balance is a credit applied to the customer's next invoices.
    await stripe().customers.createBalanceTransaction(
      customerId,
      { amount: -amountCents, currency: "usd", description: "Referral reward: a month of Pro" },
      { idempotencyKey },
    );
  },
};

/** Cancels every live Stripe subscription for an account that is being deleted, so it's never billed again. */
export async function stripeCancelAll(subscriptionIds: string[]): Promise<void> {
  for (const id of subscriptionIds) {
    try {
      await stripe().subscriptions.cancel(id, { prorate: false });
    } catch (e) {
      // Already canceled or unknown: nothing left to bill.
      if ((e as { code?: string }).code !== "resource_missing") throw e;
    }
  }
}

/**
 * Creates SHOCKWIRE's products and prices in Stripe (test mode), plus a Customer Portal configuration
 * that allows switching plans and cancelling at period end. Safe to run again: anything that already
 * exists (by lookup key or metadata) is left alone.
 *
 *   STRIPE_SECRET_KEY=sk_test_... pnpm stripe:setup
 *   STRIPE_SECRET_KEY=sk_test_... pnpm stripe:setup --webhook https://your-domain/api/billing/webhook
 */
import Stripe from "stripe";
import { billing, launchOffers, plans } from "../config/plans";
import { handledEventTypes } from "../lib/billing/event-types";

const key = process.env.STRIPE_SECRET_KEY;
if (!key) {
  console.error("Set STRIPE_SECRET_KEY (a test key, sk_test_...) first.");
  process.exit(1);
}
if (!key.startsWith("sk_test_") && !process.argv.includes("--live")) {
  console.error("Refusing to run against a live key. Pass --live if you really mean it.");
  process.exit(1);
}
const stripe = new Stripe(key);
const cents = (n: number) => Math.round(n * 100);

async function product(plan: "pro" | "elite") {
  const found = await stripe.products.search({ query: `metadata['app']:'shockwire' AND metadata['plan']:'${plan}'` });
  if (found.data[0]) return found.data[0];
  return stripe.products.create({ name: `SHOCKWIRE ${plans[plan].name}`, metadata: { app: "shockwire", plan } });
}

async function price(productId: string, lookupKey: string, amount: number, interval: "month" | "year", meta: Record<string, string>) {
  const found = await stripe.prices.list({ lookup_keys: [lookupKey], limit: 1 });
  if (found.data[0]) {
    console.log(`  ${lookupKey}: exists (${found.data[0].id})`);
    return found.data[0];
  }
  const p = await stripe.prices.create({
    product: productId,
    currency: billing.currency,
    unit_amount: cents(amount),
    recurring: { interval },
    lookup_key: lookupKey,
    metadata: meta,
  });
  console.log(`  ${lookupKey}: created (${p.id})`);
  return p;
}

async function main() {
  const k = billing.lookupKeys;
  const pro = await product("pro");
  const elite = await product("elite");
  console.log("Prices:");
  const proMonth = await price(pro.id, k.pro_month, plans.pro.monthly, "month", { plan: "pro", interval: "month" });
  const proYear = await price(pro.id, k.pro_year, plans.pro.annual, "year", { plan: "pro", interval: "year" });
  await price(pro.id, k.pro_founding, launchOffers.foundingMember.annual, "year", { plan: "pro", interval: "year", founding: "true" });
  const eliteMonth = await price(elite.id, k.elite_month, plans.elite.monthly, "month", { plan: "elite", interval: "month" });
  const eliteYear = await price(elite.id, k.elite_year, plans.elite.annual, "year", { plan: "elite", interval: "year" });

  const configs = await stripe.billingPortal.configurations.list({ limit: 10 });
  if (!configs.data.some((c) => c.metadata?.app === "shockwire")) {
    await stripe.billingPortal.configurations.create({
      metadata: { app: "shockwire" },
      business_profile: { headline: "Manage your SHOCKWIRE plan" },
      features: {
        customer_update: { enabled: true, allowed_updates: ["email"] },
        payment_method_update: { enabled: true },
        invoice_history: { enabled: true },
        subscription_cancel: { enabled: true, mode: "at_period_end" },
        subscription_update: {
          enabled: true,
          default_allowed_updates: ["price"],
          proration_behavior: "create_prorations",
          products: [
            { product: pro.id, prices: [proMonth.id, proYear.id] },
            { product: elite.id, prices: [eliteMonth.id, eliteYear.id] },
          ],
        },
      },
    });
    console.log("Customer Portal configuration: created");
  } else {
    console.log("Customer Portal configuration: exists");
  }

  const i = process.argv.indexOf("--webhook");
  if (i > 0 && process.argv[i + 1]) {
    const url = process.argv[i + 1];
    const hooks = await stripe.webhookEndpoints.list({ limit: 100 });
    if (hooks.data.some((h) => h.url === url)) {
      console.log(`Webhook endpoint for ${url}: exists (its signing secret is shown once, in the Dashboard)`);
    } else {
      const h = await stripe.webhookEndpoints.create({ url, enabled_events: [...handledEventTypes] });
      console.log(`Webhook endpoint created. Put this in STRIPE_WEBHOOK_SECRET: ${h.secret}`);
    }
  } else {
    console.log("For local webhooks: stripe listen --forward-to localhost:3000/api/billing/webhook");
  }
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});

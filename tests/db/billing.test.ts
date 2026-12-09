import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, connect, createUser, url } from "./helpers";

// lib/db reads DATABASE_URL lazily, so point it at the test database before the billing code runs.
if (url) process.env.DATABASE_URL = url;

const { handleBillingEvent } = await import("@/lib/billing/events");
const { planCheckout } = await import("@/lib/billing/checkout");
const { completeMockCheckout, currentSubscription, mockPortalAction } = await import("@/lib/billing/mock");
const { attachReferral } = await import("@/lib/billing/referrals");
const { countDaily } = await import("@/lib/billing/usage");

/**
 * The billing lifecycle through the same handler Stripe's webhooks use: subscribe, upgrade, downgrade,
 * cancel, failed payment and grace, replays and out-of-order events, referrals and usage counters.
 */
describe.skipIf(!url)("billing", () => {
  let c: pg.Client;
  let user: string;
  const email = "billing-user@example.test";

  const plan = async (id: string) => (await c.query<{ p: string }>("select public.effective_plan($1) as p", [id])).rows[0].p;
  const cached = async (id: string) => (await c.query<{ plan: string }>("select plan from public.profiles where id = $1", [id])).rows[0].plan;

  beforeAll(async () => {
    c = await connect();
    user = await createUser(c, email);
  });
  afterAll(async () => {
    await c?.query("delete from auth.users where email like 'billing-%@example.test'");
    await c?.end();
    const { __swPool } = globalThis;
    await __swPool?.end();
    globalThis.__swPool = undefined;
  });

  it("starts free", async () => {
    expect(await plan(user)).toBe("free");
  });

  it("subscribes with a trial on annual Pro, and a replayed webhook changes nothing", async () => {
    const p = await planCheckout({ id: user, email }, "pro", "year");
    expect(p.trialDays).toBeGreaterThan(0);
    const { events } = await completeMockCheckout(p, "success");
    expect(await plan(user)).toBe("pro");
    expect(await cached(user)).toBe("pro");
    const sub = await currentSubscription(user);
    expect(sub?.status).toBe("trialing");

    const before = (await c.query("select * from public.subscriptions where user_id = $1", [user])).rows;
    for (const e of events) expect((await handleBillingEvent(e)).duplicate).toBe(true);
    const after = (await c.query("select * from public.subscriptions where user_id = $1", [user])).rows;
    expect(after).toEqual(before);
    const n = (await c.query<{ n: number }>("select count(*)::int as n from public.webhook_events where id = any($1)", [events.map((e) => e.id)])).rows[0].n;
    expect(n).toBe(events.length);
  });

  it("refuses a second checkout while a plan is live", async () => {
    await expect(planCheckout({ id: user, email }, "elite", "month")).rejects.toMatchObject({ status: 409 });
  });

  it("upgrades and downgrades", async () => {
    await mockPortalAction(user, { type: "change", plan: "elite", interval: "month" });
    expect(await plan(user)).toBe("elite");
    await mockPortalAction(user, { type: "change", plan: "pro", interval: "month" });
    expect(await plan(user)).toBe("pro");
    expect((await currentSubscription(user))?.lookup_key).toBe("shockwire_pro_monthly");
  });

  it("keeps the plan through a failed payment until the grace period ends", async () => {
    await mockPortalAction(user, { type: "fail_payment" });
    const sub = (await c.query<{ status: string; grace_until: Date | null }>("select status, grace_until from public.subscriptions where user_id = $1", [user])).rows[0];
    expect(sub.status).toBe("past_due");
    expect(sub.grace_until).not.toBeNull();
    expect(await plan(user)).toBe("pro");

    await c.query("update public.subscriptions set grace_until = now() - interval '1 minute' where user_id = $1", [user]);
    expect(await plan(user)).toBe("free");

    await mockPortalAction(user, { type: "pay" });
    expect(await plan(user)).toBe("pro");
    expect((await currentSubscription(user))?.status).toBe("active");
  });

  it("ignores an event older than the one already applied", async () => {
    const sub = await currentSubscription(user);
    const stale = {
      id: "evt_test_stale",
      type: "customer.subscription.updated",
      created: 1_000_000,
      data: {
        object: {
          id: sub!.id,
          customer: sub!.customer_id,
          status: "canceled",
          metadata: { user_id: user },
          items: { data: [{ price: { id: "price_x", lookup_key: "shockwire_elite_annual" } }] },
        },
      },
    };
    await handleBillingEvent(stale);
    expect((await currentSubscription(user))?.status).toBe("active");
    expect(await plan(user)).toBe("pro");
  });

  it("cancels at period end, then for good", async () => {
    await mockPortalAction(user, { type: "cancel" });
    expect((await currentSubscription(user))?.cancel_at_period_end).toBe(true);
    expect(await plan(user)).toBe("pro");
    await mockPortalAction(user, { type: "cancel_now" });
    expect(await plan(user)).toBe("free");
    expect(await cached(user)).toBe("free");
  });

  it("gives no second trial to a returning subscriber", async () => {
    const p = await planCheckout({ id: user, email }, "pro", "year");
    expect(p.trialDays).toBe(0);
  });

  it("rewards the referrer once, on the friend's first paid invoice", async () => {
    const referrer = await createUser(c, "billing-referrer@example.test");
    const friend = await createUser(c, "billing-friend@example.test");
    const code = (await c.query<{ referral_code: string }>("select referral_code from public.profiles where id = $1", [referrer])).rows[0].referral_code;
    expect(await attachReferral(referrer, code)).toBe(false);
    expect(await attachReferral(friend, code)).toBe(true);

    const p = await planCheckout({ id: friend, email: "billing-friend@example.test" }, "pro", "month");
    expect(p.referred).toBe(true);
    expect(p.trialDays).toBe(30);
    await completeMockCheckout(p, "success");
    // The trial invoice is $0, so nothing yet.
    expect((await c.query("select 1 from public.billing_credits where user_id = $1", [referrer])).rowCount).toBe(0);

    await mockPortalAction(friend, { type: "pay" });
    await mockPortalAction(friend, { type: "pay" });
    expect((await c.query("select 1 from public.billing_credits where user_id = $1", [referrer])).rowCount).toBe(1);
    expect((await c.query<{ status: string }>("select status from public.referrals where referee_id = $1", [friend])).rows[0].status).toBe("rewarded");
  });

  it("counts free explainers per distinct symbol", async () => {
    const u = await createUser(c, "billing-usage@example.test");
    const opts = { feature: "explainer" as const, plan: "free" as const, userId: u, viewer: "v" };
    const first = await countDaily({ ...opts, key: "AAA" });
    expect(first.allowed).toBe(true);
    const lim = first.limit;
    for (let i = 1; i < lim; i++) expect((await countDaily({ ...opts, key: `S${i}` })).allowed).toBe(true);
    expect((await countDaily({ ...opts, key: "AAA" })).allowed).toBe(true);
    expect((await countDaily({ ...opts, key: "ZZZ" })).allowed).toBe(false);
    expect((await countDaily({ ...opts, plan: "pro", key: "ZZZ" })).allowed).toBe(true);
  });

  it("keeps billing rows private and read-only to their owner", async () => {
    const other = await createUser(c, "billing-other@example.test");
    const own = await as(c, user, async () => (await c.query("select id from public.subscriptions")).rowCount);
    expect(own).toBeGreaterThan(0);
    const theirs = await as(c, other, async () => (await c.query("select id from public.subscriptions where user_id = $1", [user])).rowCount);
    expect(theirs).toBe(0);
    await expect(as(c, user, () => c.query("update public.subscriptions set status = 'active' where user_id = $1", [user]))).rejects.toThrow();
    await expect(as(c, user, () => c.query("update public.profiles set plan = 'elite' where id = $1", [user]))).rejects.toThrow();
    await expect(as(c, user, () => c.query("insert into public.billing_credits (user_id, source, months) values ($1, 'referral', 1)", [user]))).rejects.toThrow();
    for (const t of ["webhook_events", "ad_campaigns", "ad_events", "affiliate_clicks"]) {
      const n = await as(c, user, async () => (await c.query(`select 1 from public.${t}`).catch(() => ({ rowCount: 0 }))).rowCount);
      expect(n, t).toBe(0);
    }
    const partners = await as(c, null, async () => (await c.query("select id from public.affiliate_partners")).rowCount);
    expect(partners).toBe(0);
  });
});

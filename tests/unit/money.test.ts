import Stripe from "stripe";
import { afterEach, describe, expect, it } from "vitest";
import { ads } from "@/config/ads";
import { interstitials } from "@/config/feed";
import { billing, plans } from "@/config/plans";
import { placeFeedExtras } from "@/lib/ads/placement";
import type { AdCreative } from "@/lib/ads/types";
import { can, limit } from "@/lib/billing/entitlements";
import { priceToPlan } from "@/lib/billing/events";
import { verifyStripeEvent } from "@/lib/billing/stripe";
import type { FeedItem } from "@/lib/feed/items";
import type { MarketEvent } from "@/lib/types";

describe("entitlements", () => {
  it("gives paid plans what free doesn't", () => {
    expect(can("free", "csvExport")).toBe(false);
    expect(can("pro", "csvExport")).toBe(true);
    expect(can("free", "adFree")).toBe(false);
    expect(can("pro", "adFree")).toBe(true);
    expect(can("free", "eventAlerts")).toBe(false);
    expect(can("elite", "fullArchive")).toBe(true);
    expect(limit("free", "explainersPerDay")).toBe(plans.free.limits.explainersPerDay);
    expect(limit("pro", "priceAlerts")).toBeGreaterThan(limit("free", "priceAlerts"));
  });
});

describe("priceToPlan", () => {
  it("maps every lookup key and nothing else", () => {
    const k = billing.lookupKeys;
    expect(priceToPlan({ id: "p", lookup_key: k.pro_month })).toEqual({ plan: "pro", interval: "month", founding: false });
    expect(priceToPlan({ id: "p", lookup_key: k.pro_founding })).toEqual({ plan: "pro", interval: "year", founding: true });
    expect(priceToPlan({ id: "p", lookup_key: k.elite_year })).toEqual({ plan: "elite", interval: "year", founding: false });
    expect(priceToPlan({ id: "p", lookup_key: "someone_elses_price" })).toBeNull();
  });
});

describe("Stripe signatures", () => {
  const secret = "whsec_test_unit";
  afterEach(() => {
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_WEBHOOK_SECRET;
  });
  it("accepts a signed payload and rejects a tampered one", () => {
    process.env.STRIPE_SECRET_KEY = "sk_test_unit";
    process.env.STRIPE_WEBHOOK_SECRET = secret;
    const payload = JSON.stringify({ id: "evt_1", object: "event", type: "invoice.paid", created: 1, data: { object: {} } });
    const header = new Stripe("sk_test_unit").webhooks.generateTestHeaderString({ payload, secret });
    expect(verifyStripeEvent(payload, header).id).toBe("evt_1");
    expect(() => verifyStripeEvent(payload.replace("evt_1", "evt_2"), header)).toThrow();
  });
});

const ev = (id: string, category: string, impact: number): FeedItem => ({
  kind: "event",
  key: id,
  event: { id, category, severityPredicted: impact, severityMeasured: impact } as unknown as MarketEvent,
});
const ad = (id: string, categories: string[] = []): AdCreative => ({
  id,
  advertiser: "A",
  headline: "H",
  body: "",
  cta: "Go",
  clickUrl: "/x",
  categories,
  isSample: true,
});

describe("feed ad placement", () => {
  const calm = Array.from({ length: 40 }, (_, i) => ev(`e${i}`, "energy", 2));

  it("waits for the first slot, then spaces ads out", () => {
    const out = placeFeedExtras(calm, { ads: [ad("a"), ad("b"), ad("c")], upsell: false });
    const at = out.flatMap((x, i) => (x.kind === "sponsored" ? [i] : []));
    expect(at.length).toBeGreaterThan(0);
    expect(at[0]).toBeGreaterThanOrEqual(ads.feedFirstAfter);
    for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1]).toBeGreaterThan(interstitials.sponsoredEveryN);
  });

  it("never puts an ad next to a conflict card or a high-impact event", () => {
    const risky = calm.map((x, i) => (i % 3 === 0 ? ev(`r${i}`, "conflict", 2) : i % 3 === 1 ? ev(`h${i}`, "energy", 5) : x));
    const out = placeFeedExtras(risky, { ads: [ad("a"), ad("b")], upsell: false });
    expect(out.some((x) => x.kind === "sponsored")).toBe(false);
  });

  it("runs a contextual ad only next to its category", () => {
    const out = placeFeedExtras(calm, { ads: [ad("tech", ["tech"])], upsell: false });
    expect(out.some((x) => x.kind === "sponsored")).toBe(false);
    const out2 = placeFeedExtras(calm, { ads: [ad("nrg", ["energy"])], upsell: false });
    expect(out2.some((x) => x.kind === "sponsored")).toBe(true);
  });

  it("adds upsells only when asked, never beside an ad, and nothing after caught up", () => {
    const items: FeedItem[] = [...calm, { kind: "caught_up", key: "cu", count: 40 }, ...calm.slice(0, 20).map((x) => ({ ...x, key: `old-${x.key}` }))];
    expect(placeFeedExtras(items, { ads: [], upsell: false }).some((x) => x.kind === "upsell")).toBe(false);
    const out = placeFeedExtras(items, { ads: [ad("a"), ad("b")], upsell: true });
    expect(out.some((x) => x.kind === "upsell")).toBe(true);
    out.forEach((x, i) => {
      if (x.kind === "upsell") expect([out[i - 1]?.kind, out[i + 1]?.kind]).not.toContain("sponsored");
    });
    const cu = out.findIndex((x) => x.kind === "caught_up");
    expect(out.slice(cu).some((x) => x.kind === "sponsored" || x.kind === "upsell")).toBe(false);
  });
});

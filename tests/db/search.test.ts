import { describe, expect, it } from "vitest";
import { search as searchConfig } from "@/config/search";
import { url } from "./helpers";

process.env.DATABASE_URL = url;
const { searchEvents } = await import("@/lib/search/events");
const { eventSearchSchema } = await import("@/lib/search/schema");

const run = (q: Record<string, string>, plan: "free" | "pro" = "pro") => searchEvents(eventSearchSchema.parse(q), { plan, now: Date.now() });

describe.skipIf(!url)("event database search", () => {
  it("finds events by words in the headline", async () => {
    const r = await run({ q: "drone strike" });
    expect(r.backend).toBe("postgres");
    expect(r.rows[0]?.title).toMatch(/drone strike/i);
  });

  it("tolerates typos through trigram matching", async () => {
    const r = await run({ q: "crude termnal" });
    expect(r.rows[0]?.title).toMatch(/crude export terminal/i);
    expect(r.total).toBeGreaterThan(0);
  });

  it("finds events by ticker and by country code", async () => {
    const byTicker = await run({ q: "XLE" });
    expect(byTicker.total).toBeGreaterThan(0);
    const filtered = await run({ ticker: "XLE" });
    expect(filtered.rows.every((row) => row.tickers.length > 0)).toBe(true);
    const byCountry = await run({ country: "TW" });
    expect(byCountry.rows.every((row) => row.countries.includes("TW"))).toBe(true);
  });

  it("applies category, impact, direction and status filters", async () => {
    const r = await run({ category: "energy", minImpact: "3", direction: "up", minMove: "2" });
    for (const row of r.rows) {
      expect(row.category).toBe("energy");
      expect(row.severityMeasured ?? row.severityPredicted).toBeGreaterThanOrEqual(3);
    }
    const dev = await run({ status: "developing" });
    expect(dev.rows.every((row) => row.status === "developing")).toBe(true);
  });

  it("sorts by impact and by biggest move", async () => {
    const r = await run({ sort: "impact" });
    const levels = r.rows.map((row) => row.severityMeasured ?? row.severityPredicted);
    expect(levels).toEqual([...levels].sort((a, b) => b - a));
    const m = await run({ sort: "move" });
    const moves = m.rows.map((row) => Math.max(...row.tickers.map((t) => Math.abs(t.movePct)), 0));
    expect(moves).toEqual([...moves].sort((a, b) => b - a));
  });

  it("limits free plans to recent events plus greatest hits", async () => {
    const free = await run({}, "free");
    const pro = await run({}, "pro");
    expect(free.windowDays).toBe(30);
    expect(free.total + free.lockedCount).toBe(pro.total);
    const old = free.rows.filter((row) => Date.now() - Date.parse(row.occurredAt) > 30 * 86_400_000);
    expect(old.every((row) => row.greatestHit)).toBe(true);
  });

  it("answers in under 300ms on seed data", async () => {
    await run({ q: "oil" }); // warm the pool
    const queries: Record<string, string>[] = [{ q: "oil supply" }, { q: "NVDA" }, { category: "conflict", sort: "move" }, { q: "rates", minImpact: "2", sort: "relevance" }];
    for (const q of queries) {
      const t0 = performance.now();
      await run(q);
      expect(performance.now() - t0).toBeLessThan(searchConfig.budgetMs);
    }
  });
});

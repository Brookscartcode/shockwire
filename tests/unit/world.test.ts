import { describe, expect, it } from "vitest";
import { getWorld, buildLeaderboard } from "@/lib/providers/mock/world";
import { mockMarketData } from "@/lib/providers/mock/market";
import { seedTickers } from "@/lib/providers/mock/tickers";

const NOW = Date.UTC(2026, 11, 8, 15, 30);

describe("mock world", () => {
  it("has the seed volume the spec asks for", () => {
    const w = getWorld(NOW);
    expect(seedTickers.length).toBeGreaterThanOrEqual(150);
    expect(w.events.length).toBeGreaterThanOrEqual(40);
    expect(w.posts.length).toBeGreaterThanOrEqual(30);
    expect(w.users.length).toBeGreaterThanOrEqual(10);
    expect(w.events.every((e) => e.isSample)).toBe(true);
  });

  it("is deterministic for the same clock", () => {
    const a = getWorld(NOW).quotes.get("NVDA");
    const b = getWorld(NOW + 10).quotes.get("NVDA");
    expect(a).toEqual(b);
  });

  it("produces sane quotes", () => {
    const w = getWorld(NOW);
    for (const q of w.quotes.values()) {
      expect(q.price).toBeGreaterThan(0);
      expect(q.dayHigh).toBeGreaterThanOrEqual(q.dayLow);
      expect(q.high52).toBeGreaterThanOrEqual(q.low52);
      expect(Number.isFinite(q.changePct)).toBe(true);
    }
  });

  it("marks only fresh, high-impact events as breaking", () => {
    const w = getWorld(NOW);
    for (const e of w.events) {
      if (e.status === "breaking") {
        expect(NOW - Date.parse(e.occurredAt)).toBeLessThanOrEqual(60 * 60_000);
        expect(e.severityPredicted).toBeGreaterThanOrEqual(3);
      }
    }
    expect(w.events.some((e) => e.status === "breaking")).toBe(true);
  });

  it("computes trade P/L and flags prices outside the day's range", () => {
    const w = getWorld(NOW);
    const revenge = w.posts.find((p) => p.id === "p-13")!;
    expect(revenge.trade!.outsideRange).toBe(true);
    const fro = w.posts.find((p) => p.id === "p-01")!;
    expect(fro.trade!.outsideRange).toBe(false);
    for (const p of w.posts) if (p.trade) expect(Number.isFinite(p.trade.pnlPct)).toBe(true);
  });

  it("returns movers in order and respects the quality filter", async () => {
    const rows = await mockMarketData.getMovers({ direction: "up", timeframe: "1D", view: "gainers", quality: true, limit: 20 });
    expect(rows.length).toBeGreaterThan(5);
    for (let i = 1; i < rows.length; i++) expect(rows[i - 1].movePct).toBeGreaterThanOrEqual(rows[i].movePct);
    for (const r of rows) {
      expect(r.quote.price).toBeGreaterThanOrEqual(3);
      expect(r.momentum).toBeGreaterThanOrEqual(0);
      expect(r.momentum).toBeLessThanOrEqual(100);
    }
  });

  it("only ranks users with five or more closed trades", () => {
    const rows = buildLeaderboard(getWorld(NOW), "weekly");
    for (const r of rows) expect(r.closedTrades).toBeGreaterThanOrEqual(5);
    for (let i = 1; i < rows.length; i++) expect(rows[i - 1].score).toBeGreaterThanOrEqual(rows[i].score);
  });
});

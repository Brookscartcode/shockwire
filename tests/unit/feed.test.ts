import { describe, expect, it } from "vitest";
import { maxSameCategoryRun, interstitials } from "@/config/feed";
import { buildFeedItems } from "@/lib/feed/items";
import { diversify, rankForYou } from "@/lib/feed/rank";
import { filterFloor } from "@/lib/social/rank";
import { getWorld } from "@/lib/providers/mock/world";
import type { MarketEvent } from "@/lib/types";

const NOW = Date.UTC(2026, 11, 8, 15, 30);
const world = getWorld(NOW);
const LIVE_WINDOW = 7 * 24 * 3_600_000;
const live = world.events.filter((e) => world.now - Date.parse(e.occurredAt) <= LIVE_WINDOW);
const archive = world.events.filter((e) => world.now - Date.parse(e.occurredAt) > LIVE_WINDOW);

function longestRun(list: MarketEvent[]): number {
  let best = 0;
  let run = 0;
  list.forEach((e, i) => {
    run = i > 0 && list[i - 1].category === e.category ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}

describe("feed ranking", () => {
  it("never shows more than the configured run of one category when it can avoid it", () => {
    const sameCat = [...live].sort((a, b) => a.category.localeCompare(b.category));
    const out = diversify(sameCat);
    out.forEach((e, i) => {
      const window = out.slice(Math.max(0, i - maxSameCategoryRun), i + 1);
      if (window.length > maxSameCategoryRun && window.every((w) => w.category === e.category)) {
        // Allowed only when nothing from another category was left to show.
        expect(out.slice(i).every((r) => r.category === e.category)).toBe(true);
      }
    });
    expect(longestRun(diversify(live))).toBeLessThanOrEqual(maxSameCategoryRun);
  });

  it("keeps every event when diversifying", () => {
    expect(diversify(live).map((e) => e.id).sort()).toEqual(live.map((e) => e.id).sort());
  });

  it("cold start ranks by impact × recency", () => {
    const ranked = rankForYou(live, { now: NOW, watchlist: [], followedStories: [], categoryAffinity: {} });
    const top = ranked[0];
    const severity = (e: MarketEvent) => e.severityMeasured ?? e.severityPredicted;
    expect(severity(top)).toBeGreaterThanOrEqual(3);
  });

  it("lifts events that touch the watchlist", () => {
    const ctx = { now: NOW, watchlist: ["TSM"], followedStories: [], categoryAffinity: {} };
    const ranked = rankForYou(live, ctx);
    const idx = ranked.findIndex((e) => e.tickers.some((t) => t.symbol === "TSM"));
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(idx).toBeLessThan(5);
  });
});

describe("feed layout", () => {
  const items = buildFeedItems(live, archive, { watchlist: ["XLE"] });

  it("puts an interstitial after every N events", () => {
    const firstInterstitial = items.findIndex((i) => i.kind !== "event");
    expect(firstInterstitial).toBe(interstitials.everyN);
  });

  it("ends live events with a caught-up card, then archive", () => {
    const caught = items.findIndex((i) => i.kind === "caught_up");
    expect(items.slice(0, caught).filter((i) => i.kind === "event").length).toBe(live.length);
    expect(items.slice(caught + 1).every((i) => i.kind !== "event" || i.archive)).toBe(true);
    expect(items.at(-1)?.kind).toBe("on_this_day");
  });

  it("has unique keys", () => {
    expect(new Set(items.map((i) => i.key)).size).toBe(items.length);
  });
});

describe("the floor", () => {
  it("filters wins and losses by P/L sign", () => {
    expect(filterFloor(world.posts, "wins", NOW, []).every((p) => (p.trade?.pnlPct ?? 0) > 0)).toBe(true);
    expect(filterFloor(world.posts, "losses", NOW, []).every((p) => (p.trade?.pnlPct ?? 0) < 0)).toBe(true);
  });

  it("does not rank by raw profit size", () => {
    const wins = filterFloor(world.posts, "wins", NOW, []);
    const byProfit = [...wins].sort((a, b) => (b.trade?.pnlPct ?? 0) - (a.trade?.pnlPct ?? 0));
    expect(wins.map((p) => p.id)).not.toEqual(byProfit.map((p) => p.id));
  });
});

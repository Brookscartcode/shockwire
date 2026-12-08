import { forYouWeights, maxSameCategoryRun, recencyHalfLifeHours, type CategoryId } from "@/config/feed";
import type { MarketEvent } from "@/lib/types";

export interface RankContext {
  now: number;
  watchlist: string[];
  holdings?: string[];
  followedStories: string[];
  /** 0–1 affinity per category, from interests and history. */
  categoryAffinity: Partial<Record<CategoryId, number>>;
  seenIds?: Set<string>;
}

export function recencyScore(occurredAt: string, now: number): number {
  const hours = Math.max(0, (now - Date.parse(occurredAt)) / 3_600_000);
  return Math.pow(0.5, hours / recencyHalfLifeHours);
}

export function relevanceScore(e: MarketEvent, ctx: RankContext): number {
  const symbols = new Set([...ctx.watchlist, ...(ctx.holdings ?? [])]);
  const overlap = e.tickers.filter((t) => symbols.has(t.symbol)).length;
  const tickerPart = Math.min(1, overlap / 2);
  const storyPart = e.storyId && ctx.followedStories.includes(e.storyId) ? 1 : 0;
  const categoryPart = ctx.categoryAffinity[e.category] ?? 0;
  return Math.min(1, tickerPart * 0.6 + storyPart * 0.25 + categoryPart * 0.3);
}

function engagementScore(e: MarketEvent, maxEngagement: number): number {
  // Quality engagement: saves and shares weigh more than reactions; raw clicks aren't counted at all.
  const raw = e.engagement.saves * 2 + e.engagement.shares * 3 + e.engagement.comments;
  return maxEngagement > 0 ? raw / maxEngagement : 0;
}

export function scoreEvent(e: MarketEvent, ctx: RankContext, maxEngagement: number): number {
  const w = forYouWeights;
  const impact = (e.severityMeasured ?? e.severityPredicted) / 5;
  const novelty = ctx.seenIds?.has(e.id) ? 0 : 1;
  return (
    w.impact * impact +
    w.personalRelevance * relevanceScore(e, ctx) +
    w.recency * recencyScore(e.occurredAt, ctx.now) +
    w.qualityEngagement * engagementScore(e, maxEngagement) +
    w.novelty * novelty
  );
}

function isColdStart(ctx: RankContext): boolean {
  return (
    ctx.watchlist.length === 0 &&
    ctx.followedStories.length === 0 &&
    Object.keys(ctx.categoryAffinity).length === 0
  );
}

/** Never more than `maxSameCategoryRun` cards in a row from one category. */
export function diversify(events: MarketEvent[], maxRun = maxSameCategoryRun): MarketEvent[] {
  const pool = [...events];
  const out: MarketEvent[] = [];
  while (pool.length) {
    const runCat = out.length >= maxRun && out.slice(-maxRun).every((e) => e.category === out[out.length - 1].category)
      ? out[out.length - 1].category
      : null;
    const idx = runCat ? pool.findIndex((e) => e.category !== runCat) : 0;
    out.push(pool.splice(idx === -1 ? 0 : idx, 1)[0]);
  }
  return out;
}

export function rankForYou(events: MarketEvent[], ctx: RankContext): MarketEvent[] {
  if (isColdStart(ctx)) {
    // Cold start: impact × recency.
    const scored = events.map((e) => ({
      e,
      s: ((e.severityMeasured ?? e.severityPredicted) / 5) * recencyScore(e.occurredAt, ctx.now),
    }));
    return diversify(scored.sort((a, b) => b.s - a.s).map((x) => x.e));
  }
  const maxEngagement = Math.max(
    ...events.map((e) => e.engagement.saves * 2 + e.engagement.shares * 3 + e.engagement.comments),
  );
  const scored = events.map((e) => ({ e, s: scoreEvent(e, ctx, maxEngagement) }));
  return diversify(scored.sort((a, b) => b.s - a.s).map((x) => x.e));
}

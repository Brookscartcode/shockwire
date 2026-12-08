import { measuredThresholds, type ImpactLevel } from "@/config/impact";
import type { AssetKind, TickerRelation } from "@/lib/types";

export interface ReactionInput {
  symbol: string;
  kind: AssetKind;
  relation: TickerRelation;
  /** First-session raw move, % */
  movePct: number;
}

/**
 * Measured impact level from first-session reactions (BUILD_PROMPT 11.4).
 * 5: S&P 500 moves 2%+ either way. 4: a linked sector ETF moves 2%+ market-adjusted, or a commodity proxy 4%+.
 * 3: a linked ticker moves 3%+ market-adjusted. 2: 1.5%+. Otherwise 1.
 * `spyMovePct` is the S&P 500 (SPY) move over the same window.
 */
export function measureImpact(reactions: ReactionInput[], spyMovePct: number): ImpactLevel {
  const t = measuredThresholds;
  if (Math.abs(spyMovePct) >= t.marketWidePct) return 5;

  let level: ImpactLevel = 1;
  for (const r of reactions) {
    if (r.symbol === "SPY") continue;
    const adjusted = Math.abs(r.movePct - spyMovePct);
    const raw = Math.abs(r.movePct);
    if (r.kind === "commodity" && raw >= t.commodityPct) return 4;
    if ((r.kind === "etf" || r.kind === "index") && adjusted >= t.sectorPct) return 4;
    if (adjusted >= t.tickerPct) level = Math.max(level, 3) as ImpactLevel;
    else if (adjusted >= t.tickerMinorPct) level = Math.max(level, 2) as ImpactLevel;
  }
  return level;
}

/** Market-adjusted return: raw − SPY over the same window. */
export function marketAdjusted(rawPct: number, spyPct: number): number {
  return rawPct - spyPct;
}

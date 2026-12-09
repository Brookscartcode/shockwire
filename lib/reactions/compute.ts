import { betaLookbackDays, betaMinDays, exchange, reactionWindows, type ReactionWindowId } from "@/config/market";
import type { ImpactLevel } from "@/config/impact";
import { measureImpact } from "@/lib/impact";
import { locateEvent, sessionClose } from "@/lib/market/calendar";
import type { DailyBar } from "@/lib/providers/types";
import type { AssetKind, TickerRelation } from "@/lib/types";

/**
 * Measured reactions (BUILD_PROMPT 11.4), as a pure function of daily bars so every number can be
 * checked by hand: P0 is the last regular-session close before the event; windows end at the close of
 * the first session after it, then +1, +5 and +20 trading days. Returns are in percent.
 */

export interface ReactionTicker {
  symbol: string;
  kind: AssetKind;
  relation: TickerRelation;
}

export interface ReactionRowOut {
  symbol: string;
  window: ReactionWindowId;
  baseDate: string;
  basePrice: number;
  endDate: string;
  endPrice: number;
  rawPct: number;
  benchmarkPct: number;
  adjustedPct: number;
  beta: number | null;
  betaAdjustedPct: number | null;
}

export interface ReactionResult {
  rows: ReactionRowOut[];
  /** Null until the first session after the event has closed for the benchmark. */
  measured: ImpactLevel | null;
  /** True when the event happened during the first session (the move then includes the pre-event part of that day). */
  duringSession: boolean | null;
  /** Symbols we couldn't measure (no bars around the event). */
  missing: string[];
}

const round = (n: number, dp = 4) => Math.round(n * 10 ** dp) / 10 ** dp;

export function pctChange(from: number, to: number): number {
  return (to / from - 1) * 100;
}

/** OLS beta of daily returns against the benchmark over aligned dates. */
export function betaOf(bars: DailyBar[], bench: DailyBar[], endIndex: number, lookback = betaLookbackDays): number | null {
  const benchByDate = new Map(bench.map((b, i) => [b.date, i]));
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = Math.max(1, endIndex - lookback + 1); i <= endIndex; i++) {
    const j = benchByDate.get(bars[i].date);
    const jPrev = benchByDate.get(bars[i - 1].date);
    if (j === undefined || jPrev === undefined || j !== jPrev + 1) continue;
    ys.push(bars[i].c / bars[i - 1].c - 1);
    xs.push(bench[j].c / bench[jPrev].c - 1);
  }
  if (xs.length < betaMinDays) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let cov = 0;
  let varx = 0;
  for (let k = 0; k < xs.length; k++) {
    cov += (xs[k] - mx) * (ys[k] - my);
    varx += (xs[k] - mx) ** 2;
  }
  return varx === 0 ? null : cov / varx;
}

export function computeReactions(params: {
  eventMs: number;
  nowMs: number;
  tickers: ReactionTicker[];
  bars: Record<string, DailyBar[]>;
  benchmark?: string;
}): ReactionResult {
  const benchSymbol = params.benchmark ?? exchange.benchmark;
  const bench = params.bars[benchSymbol] ?? [];
  const benchByDate = new Map(bench.map((b) => [b.date, b]));
  const benchLoc = locateEvent(bench, params.eventMs);
  const rows: ReactionRowOut[] = [];
  const missing: string[] = [];

  const symbols = [...new Set([benchSymbol, ...params.tickers.map((t) => t.symbol)])];
  for (const symbol of symbols) {
    const bars = params.bars[symbol] ?? [];
    const loc = locateEvent(bars, params.eventMs);
    if (!loc) {
      missing.push(symbol);
      continue;
    }
    const base = bars[loc.baseIndex];
    const benchBase = benchByDate.get(base.date);
    const beta = symbol === benchSymbol ? 1 : betaOf(bars, bench, loc.baseIndex);
    for (const [window, offset] of Object.entries(reactionWindows) as [ReactionWindowId, number][]) {
      const end = bars[loc.firstIndex + offset];
      if (!end || sessionClose(end.date) > params.nowMs) continue; // not matured yet
      const benchEnd = benchByDate.get(end.date);
      if (!benchBase || !benchEnd) continue;
      const raw = pctChange(base.c, end.c);
      const benchPct = pctChange(benchBase.c, benchEnd.c);
      rows.push({
        symbol,
        window,
        baseDate: base.date,
        basePrice: base.c,
        endDate: end.date,
        endPrice: end.c,
        rawPct: round(raw),
        benchmarkPct: round(benchPct),
        adjustedPct: round(raw - benchPct),
        beta: beta === null ? null : round(beta),
        betaAdjustedPct: beta === null ? null : round(raw - beta * benchPct),
      });
    }
  }

  const firstBench = rows.find((r) => r.symbol === benchSymbol && r.window === "first");
  let measured: ImpactLevel | null = null;
  if (firstBench) {
    const kinds = new Map(params.tickers.map((t) => [t.symbol, t]));
    measured = measureImpact(
      rows
        .filter((r) => r.window === "first" && r.symbol !== benchSymbol && kinds.has(r.symbol))
        .map((r) => ({ symbol: r.symbol, kind: kinds.get(r.symbol)!.kind, relation: kinds.get(r.symbol)!.relation, movePct: r.rawPct })),
      firstBench.rawPct,
    );
  }
  return { rows, measured, duringSession: benchLoc?.duringSession ?? null, missing };
}

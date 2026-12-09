import { marketCapBands, momentumWeights, qualityFilter } from "@/config/movers";
import { sectorEtfs } from "@/config/impact";
import type { Mover, Quote, Ticker } from "@/lib/types";
import type { MoverQuery } from "./types";

/** Shared by every MarketDataProvider so the views behave the same on mock and real data. */
export function moverPool<T extends Ticker>(tickers: T[], quotes: Map<string, Quote>, q: MoverQuery): T[] {
  const band = marketCapBands.find((b) => b.id === (q.capBand ?? "all")) ?? marketCapBands[0];
  return tickers.filter((t) => {
    if (t.kind !== "stock") return false;
    const quote = quotes.get(t.symbol);
    if (!quote) return false;
    if (q.sector && q.sector !== "all" && t.sector !== q.sector) return false;
    if (t.marketCap < band.min || t.marketCap >= band.max) return false;
    if (q.minPrice && quote.price < q.minPrice) return false;
    if (q.exchange && q.exchange !== "all" && t.exchange !== q.exchange) return false;
    if (q.quality) {
      if (quote.price < qualityFilter.minPrice) return false;
      if (t.marketCap < qualityFilter.minMarketCap) return false;
      if (t.avgVolume < qualityFilter.minAvgVolume) return false;
    }
    return true;
  });
}

export function moveFor(quote: Quote, q: MoverQuery): number {
  return q.timeframe === "1D" ? quote.changePct : quote.perf[q.timeframe];
}

export function rankMovers(rows: Omit<Mover, "rank">[], q: MoverQuery): Mover[] {
  const up = q.direction === "up";
  switch (q.view) {
    case "gainers":
      rows = rows.filter((r) => r.movePct > 0).sort((a, b) => b.movePct - a.movePct);
      break;
    case "losers":
      rows = rows.filter((r) => r.movePct < 0).sort((a, b) => a.movePct - b.movePct);
      break;
    case "active":
      rows = rows.filter((r) => (up ? r.movePct > 0 : r.movePct < 0)).sort((a, b) => b.quote.volume * b.quote.price - a.quote.volume * a.quote.price);
      break;
    case "unusual_volume":
      rows = rows.filter((r) => r.quote.relVolume >= 1.5 && (up ? r.movePct > 0 : r.movePct < 0)).sort((a, b) => b.quote.relVolume - a.quote.relVolume);
      break;
    case "highs":
      rows = rows.filter((r) => r.quote.price >= r.quote.high52 * 0.97).sort((a, b) => b.movePct - a.movePct);
      break;
    case "lows":
      rows = rows.filter((r) => r.quote.price <= r.quote.low52 * 1.03).sort((a, b) => a.movePct - b.movePct);
      break;
    case "gap_downs":
      rows = rows.filter((r) => r.quote.gapPct < 0).sort((a, b) => a.quote.gapPct - b.quote.gapPct);
      break;
    case "trending":
      rows = rows.filter((r) => r.bullShare >= 50).sort((a, b) => b.mentions - a.mentions);
      break;
    case "trending_bearish":
      rows = rows.filter((r) => r.bullShare < 50).sort((a, b) => b.mentions - a.mentions);
      break;
  }
  return rows.slice(0, q.limit).map((r, i) => ({ ...r, rank: i + 1 }));
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * A mover row from market data alone. Catalysts, sentiment and mentions come from our own events and
 * posts, which the data layer adds; a provider leaves them neutral.
 */
export function plainMover(ticker: Ticker, quote: Quote, quotes: Map<string, Quote>, movePct: number, sparkline: number[], timeframe: string): Omit<Mover, "rank"> {
  const spy = quotes.get("SPY")?.changePct ?? 0;
  const etfSymbol = sectorEtfs[ticker.sector] ?? "SPY";
  const sectorMove = quotes.get(etfSymbol)?.changePct ?? spy;
  const market = r2(spy * ticker.beta);
  const sector = r2(etfSymbol === "SPY" ? 0 : sectorMove - spy);
  const up = movePct >= 0;
  const trend = ((up ? quote.price > quote.sma20 : quote.price < quote.sma20) ? 0.5 : 0) + ((up ? quote.price > quote.sma50 : quote.price < quote.sma50) ? 0.5 : 0);
  const w = momentumWeights;
  const momentum = Math.round(100 * (w.move * Math.min(1, Math.abs(movePct) / (timeframe === "1D" ? 10 : 30)) + w.relativeVolume * Math.min(1, Math.max(0, (quote.relVolume - 1) / 3)) + w.trend * trend));
  return {
    ticker,
    quote,
    movePct,
    sparkline,
    catalyst: null,
    bullShare: 50,
    momentum,
    mentions: 0,
    riskFlags: [],
    attribution: { market, sector, stock: r2(quote.changePct - market - sector), sectorEtf: etfSymbol },
    drawdownPct: quote.high52 ? r2((quote.price / quote.high52 - 1) * 100) : 0,
  };
}

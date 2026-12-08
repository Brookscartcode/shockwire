import { marketCapBands, qualityFilter } from "@/config/movers";
import type { Candle, Mover } from "@/lib/types";
import type { CandleRange, MarketDataProvider, MoverQuery } from "@/lib/providers/types";
import { hashString } from "@/lib/utils/random";
import { MS } from "@/lib/utils/time";
import { buildMover, getWorld, historyFor, intradaySpark, seedTickers, tickerBySymbol } from "./world";

function strip<T extends { basePrice?: number }>(t: T): Omit<T, "basePrice"> {
  const { basePrice: _omit, ...rest } = t;
  void _omit;
  return rest;
}

export const mockMarketData: MarketDataProvider = {
  id: "mock",
  isMock: true,

  async getQuotes(symbols) {
    const world = getWorld(Date.now());
    return symbols.map((s) => world.quotes.get(s)).filter((q) => q !== undefined);
  },

  async getMovers(q: MoverQuery): Promise<Mover[]> {
    const world = getWorld(Date.now());
    const band = marketCapBands.find((b) => b.id === (q.capBand ?? "all")) ?? marketCapBands[0];
    const pool = seedTickers.filter((t) => {
      if (t.kind !== "stock") return false;
      const quote = world.quotes.get(t.symbol)!;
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

    const move = (symbol: string) => {
      const quote = world.quotes.get(symbol)!;
      return q.timeframe === "1D" ? quote.changePct : quote.perf[q.timeframe];
    };
    let rows = pool.map((t) => buildMover(t.symbol, world, move(t.symbol), q.timeframe));
    const up = q.direction === "up";

    switch (q.view) {
      case "gainers":
        rows = rows.filter((r) => r.movePct > 0).sort((a, b) => b.movePct - a.movePct);
        break;
      case "losers":
        rows = rows.filter((r) => r.movePct < 0).sort((a, b) => a.movePct - b.movePct);
        break;
      case "active":
        rows = rows
          .filter((r) => (up ? r.movePct > 0 : r.movePct < 0))
          .sort((a, b) => b.quote.volume * b.quote.price - a.quote.volume * a.quote.price);
        break;
      case "unusual_volume":
        rows = rows
          .filter((r) => r.quote.relVolume >= 1.5 && (up ? r.movePct > 0 : r.movePct < 0))
          .sort((a, b) => b.quote.relVolume - a.quote.relVolume);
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
  },

  async getCandles(symbol, range: CandleRange): Promise<Candle[]> {
    const now = Date.now();
    if (!tickerBySymbol.has(symbol)) return [];
    if (range === "1D") {
      const pts = intradaySpark(symbol, now);
      const start = now - pts.length * 8 * MS.minute;
      return pts.map((c, i) => ({ t: Math.floor((start + i * 8 * MS.minute) / 1000), o: c, h: c, l: c, c, v: 0 }));
    }
    const { candles } = historyFor(symbol, now);
    const n = { "5D": 5, "1M": 22, "6M": 126, "1Y": 252, "5Y": candles.length }[range];
    return candles.slice(-n);
  },

  async getProfile(symbol) {
    const t = tickerBySymbol.get(symbol.toUpperCase());
    return t ? strip(t) : null;
  },

  async searchSymbols(query, limit = 8) {
    const q = query.trim().toUpperCase();
    if (!q) return [];
    const scored = seedTickers
      .map((t) => {
        const name = t.name.toUpperCase();
        const score = t.symbol === q ? 0 : t.symbol.startsWith(q) ? 1 : name.startsWith(q) ? 2 : name.includes(q) ? 3 : 9;
        return { t, score };
      })
      .filter((x) => x.score < 9)
      .sort((a, b) => a.score - b.score || b.t.marketCap - a.t.marketCap);
    return scored.slice(0, limit).map((x) => strip(x.t));
  },

  async listTickers() {
    return seedTickers.map(strip);
  },

  async getEarningsDate(symbol) {
    const t = tickerBySymbol.get(symbol);
    if (!t || t.kind !== "stock") return null;
    const days = 3 + (hashString(`${symbol}:earn`) % 60);
    return new Date(Date.now() + days * MS.day).toISOString();
  },

  async getMarketStatus() {
    return { open: true, label: "Demo market (always open)" };
  },
};

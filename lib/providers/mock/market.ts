import { moveFor, moverPool, rankMovers } from "@/lib/providers/movers";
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
    const pool = moverPool(seedTickers, world.quotes, q);
    return rankMovers(pool.map((t) => buildMover(t.symbol, world, moveFor(world.quotes.get(t.symbol)!, q), q.timeframe)), q);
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

  hasRealHistory: false,

  async getDailyBars(symbol, from, to) {
    if (!tickerBySymbol.has(symbol)) return [];
    const { candles } = historyFor(symbol, Date.now());
    return candles
      .map((c) => ({ date: new Date(c.t * 1000).toISOString().slice(0, 10), o: c.o, h: c.h, l: c.l, c: c.c, v: c.v }))
      .filter((b) => b.date >= from && b.date <= to);
  },
};

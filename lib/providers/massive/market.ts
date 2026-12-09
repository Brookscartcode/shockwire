import "server-only";
import { sectorEtfs } from "@/config/impact";
import { providerSettings } from "@/config/providers";
import { addDays, exchangeDate } from "@/lib/market/calendar";
import { seedTickers, tickerBySymbol } from "@/lib/providers/mock/tickers";
import type { Candle, Mover, Quote, Ticker } from "@/lib/types";
import { getJson, mapLimit, TtlCache } from "../http";
import { moveFor, moverPool, plainMover, rankMovers } from "../movers";
import type { CandleRange, DailyBar, MarketDataProvider, MoverQuery } from "../types";

/**
 * Massive (formerly Polygon.io) market data. Docs: https://massive.com/docs/rest/stocks/overview
 * The ticker universe is our own `tickers` list (the same real symbols the seed uses), so nothing outside it
 * is ever shown or saved. Quotes come from the snapshot endpoint; 52-week range, SMAs and performance from
 * cached daily bars.
 */

const cfg = providerSettings.massive;

interface Agg { o: number; h: number; l: number; c: number; v: number; t: number }
interface AggsResponse { results?: Agg[]; next_url?: string; status: string }
interface SnapBar { o: number; h: number; l: number; c: number; v: number }
interface SnapTicker {
  ticker: string;
  todaysChange?: number;
  todaysChangePerc?: number;
  day?: SnapBar;
  prevDay?: SnapBar;
  min?: SnapBar & { t?: number };
  lastTrade?: { p: number; t: number };
  updated?: number;
}
interface SnapshotResponse { tickers?: SnapTicker[]; status: string }

function key(): string {
  const k = process.env.MASSIVE_API_KEY;
  if (!k) throw new Error("MASSIVE_API_KEY is not set");
  return k;
}

function get<T>(pathAndQuery: string): Promise<T> {
  const url = pathAndQuery.startsWith("http") ? pathAndQuery : `${cfg.baseUrl}${pathAndQuery}`;
  return getJson<T>("massive", url, { headers: { authorization: `Bearer ${key()}` } });
}

/**
 * Daily bars are timestamped at the start of their window: midnight ET historically, and 9 p.m. ET the
 * evening before since Massive added the overnight session (2026-12-07). Four hours later is the session
 * date in both cases.
 */
export function aggDate(t: number): string {
  return exchangeDate(t + 4 * 3_600_000);
}

export function toDailyBars(results: Agg[]): DailyBar[] {
  return results.map((a) => ({ date: aggDate(a.t), o: a.o, h: a.h, l: a.l, c: a.c, v: a.v }));
}

async function fetchDaily(symbol: string, from: string, to: string): Promise<DailyBar[]> {
  const out: Agg[] = [];
  let next: string | undefined = `/v2/aggs/ticker/${encodeURIComponent(symbol)}/range/1/day/${from}/${to}?adjusted=true&sort=asc&limit=50000`;
  for (let page = 0; next && page < 5; page++) {
    const r: AggsResponse = await get<AggsResponse>(next);
    out.push(...(r.results ?? []));
    next = r.next_url;
  }
  return toDailyBars(out);
}

interface Stats { closes: number[]; high52: number; low52: number; sma20: number; sma50: number; perf: Quote["perf"]; avgVolume: number }
const statsCache = new TtlCache<Promise<Stats | null>>(cfg.statsTtlMinutes * 60_000);
const quoteCache = new TtlCache<Quote>(cfg.quoteTtlSeconds * 1000, 5000);

function statsFor(symbol: string): Promise<Stats | null> {
  const hit = statsCache.get(symbol);
  if (hit) return hit;
  const today = exchangeDate(Date.now());
  const p = fetchDaily(symbol, addDays(today, -380), addDays(today, -1))
    .then((bars) => {
      if (bars.length < 2) return null;
      const closes = bars.map((b) => b.c);
      const last = closes[closes.length - 1];
      const at = (n: number) => closes[Math.max(0, closes.length - 1 - n)];
      const ytdBase = bars.filter((b) => b.date < `${today.slice(0, 4)}-01-01`).at(-1)?.c ?? closes[0];
      const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
      const last252 = bars.slice(-252);
      return {
        closes,
        high52: Math.max(...last252.map((b) => b.h)),
        low52: Math.min(...last252.map((b) => b.l)),
        sma20: avg(closes.slice(-20)),
        sma50: avg(closes.slice(-50)),
        perf: { "1W": (last / at(5) - 1) * 100, "1M": (last / at(21) - 1) * 100, YTD: (last / ytdBase - 1) * 100 },
        avgVolume: avg(bars.slice(-30).map((b) => b.v)),
      };
    })
    .catch((e) => {
      console.warn(`massive stats ${symbol}:`, e instanceof Error ? e.message : e);
      return null;
    });
  return statsCache.set(symbol, p);
}

const r2 = (n: number) => Math.round(n * 100) / 100;

function toQuote(s: SnapTicker, stats: Stats | null): Quote | null {
  const price = s.lastTrade?.p ?? s.min?.c ?? s.day?.c;
  const prevClose = s.prevDay?.c;
  if (!price || !prevClose) return null;
  const day = s.day ?? { o: price, h: price, l: price, c: price, v: 0 };
  const sinceLast = (price / (stats?.closes.at(-1) ?? prevClose) - 1) * 100;
  const updated = s.updated ? s.updated / 1e6 : Date.now(); // nanoseconds
  return {
    symbol: s.ticker,
    price: r2(price),
    prevClose: r2(prevClose),
    open: r2(day.o || price),
    dayHigh: r2(Math.max(day.h || price, price)),
    dayLow: r2(Math.min(day.l || price, price)),
    change: r2(price - prevClose),
    changePct: r2((price / prevClose - 1) * 100),
    volume: day.v,
    relVolume: stats?.avgVolume ? r2(day.v / stats.avgVolume) : 1,
    high52: r2(Math.max(stats?.high52 ?? price, price)),
    low52: r2(Math.min(stats?.low52 ?? price, price)),
    perf: stats
      ? { "1W": r2(stats.perf["1W"] + sinceLast), "1M": r2(stats.perf["1M"] + sinceLast), YTD: r2(stats.perf.YTD + sinceLast) }
      : { "1W": 0, "1M": 0, YTD: 0 },
    sma20: r2(stats?.sma20 ?? price),
    sma50: r2(stats?.sma50 ?? price),
    gapPct: r2(((day.o || price) / prevClose - 1) * 100),
    delayed: process.env.MASSIVE_REALTIME !== "1",
    asOf: new Date(updated).toISOString(),
  };
}

async function snapshot(symbols: string[]): Promise<Map<string, SnapTicker>> {
  const out = new Map<string, SnapTicker>();
  for (let i = 0; i < symbols.length; i += 250) {
    const chunk = symbols.slice(i, i + 250);
    const r = await get<SnapshotResponse>(`/v2/snapshot/locale/us/markets/stocks/tickers?tickers=${chunk.map(encodeURIComponent).join(",")}`);
    for (const t of r.tickers ?? []) out.set(t.ticker, t);
  }
  return out;
}

async function quotes(symbols: string[], withStats: (s: string) => boolean = () => true): Promise<Map<string, Quote>> {
  const known = [...new Set(symbols.filter((s) => tickerBySymbol.has(s)))];
  const out = new Map<string, Quote>();
  const need = known.filter((s) => {
    const q = quoteCache.get(s);
    if (q) out.set(s, q);
    return !q;
  });
  if (need.length) {
    const snaps = await snapshot(need);
    const stats = await mapLimit(need, cfg.concurrency, (s) => (withStats(s) ? statsFor(s) : Promise.resolve(null)));
    need.forEach((s, i) => {
      const snap = snaps.get(s);
      const q = snap ? toQuote(snap, stats[i]) : null;
      if (q) out.set(s, withStats(s) ? quoteCache.set(s, q) : q);
    });
  }
  return out;
}

function strip(t: (typeof seedTickers)[number]): Ticker {
  const { basePrice: _omit, ...rest } = t;
  void _omit;
  return rest;
}

const rangeDays: Record<Exclude<CandleRange, "1D">, number> = { "5D": 8, "1M": 32, "6M": 185, "1Y": 366, "5Y": 1830 };

export const massiveMarketData: MarketDataProvider = {
  id: "massive",
  isMock: false,
  hasRealHistory: true,

  async getQuotes(symbols) {
    const map = await quotes(symbols);
    return symbols.map((s) => map.get(s)).filter((q) => q !== undefined);
  },

  async getMovers(q: MoverQuery): Promise<Mover[]> {
    // One snapshot call for the universe; daily-bar stats only where the view needs them.
    const needsStats = q.timeframe !== "1D" || ["highs", "lows", "unusual_volume"].includes(q.view);
    const universe = seedTickers.filter((t) => t.kind === "stock").map((t) => t.symbol);
    const refs = ["SPY", ...new Set(Object.values(sectorEtfs))];
    const all = await quotes([...universe, ...refs], (s) => needsStats || refs.includes(s));
    const pool = moverPool(seedTickers, all, q);
    const prelim = rankMovers(pool.map((t) => plainMover(strip(t), all.get(t.symbol)!, all, moveFor(all.get(t.symbol)!, q), [], q.timeframe)), q);
    // Fill stats and sparklines for the rows we return.
    const stats = await mapLimit(prelim, cfg.concurrency, (m) => statsFor(m.ticker.symbol));
    return prelim.map((m, i) => {
      const s = stats[i];
      const n = q.timeframe === "1W" ? 6 : q.timeframe === "1M" ? 22 : q.timeframe === "YTD" ? 120 : 0;
      return { ...m, sparkline: s ? (n ? s.closes.slice(-n) : s.closes.slice(-2)) : [] };
    });
  },

  async getCandles(symbol, range: CandleRange): Promise<Candle[]> {
    if (!tickerBySymbol.has(symbol)) return [];
    const today = exchangeDate(Date.now());
    if (range === "1D") {
      const r = await get<AggsResponse>(`/v2/aggs/ticker/${encodeURIComponent(symbol)}/range/5/minute/${today}/${today}?adjusted=true&sort=asc&limit=500`);
      return (r.results ?? []).map((a) => ({ t: Math.floor(a.t / 1000), o: a.o, h: a.h, l: a.l, c: a.c, v: a.v }));
    }
    const r = await get<AggsResponse>(`/v2/aggs/ticker/${encodeURIComponent(symbol)}/range/1/day/${addDays(today, -rangeDays[range])}/${today}?adjusted=true&sort=asc&limit=50000`);
    return (r.results ?? []).map((a) => ({ t: Math.floor(Date.parse(`${aggDate(a.t)}T00:00:00Z`) / 1000), o: a.o, h: a.h, l: a.l, c: a.c, v: a.v }));
  },

  async getProfile(symbol) {
    const t = tickerBySymbol.get(symbol.toUpperCase());
    return t ? strip(t) : null;
  },

  async searchSymbols(query, limit = 8) {
    const q = query.trim().toUpperCase();
    if (!q) return [];
    return seedTickers
      .map((t) => ({ t, score: t.symbol === q ? 0 : t.symbol.startsWith(q) ? 1 : t.name.toUpperCase().startsWith(q) ? 2 : t.name.toUpperCase().includes(q) ? 3 : 9 }))
      .filter((x) => x.score < 9)
      .sort((a, b) => a.score - b.score || b.t.marketCap - a.t.marketCap)
      .slice(0, limit)
      .map((x) => strip(x.t));
  },

  async listTickers() {
    return seedTickers.map(strip);
  },

  // Massive's stocks plans don't include an earnings calendar; the explainer works without it.
  async getEarningsDate() {
    return null;
  },

  async getMarketStatus() {
    const r = await get<{ market?: string; earlyHours?: boolean; afterHours?: boolean }>("/v1/marketstatus/now");
    const open = r.market === "open";
    const delayed = process.env.MASSIVE_REALTIME !== "1";
    const label = open ? "Market open" : r.earlyHours ? "Pre-market" : r.afterHours ? "After hours" : "Market closed";
    return { open, label: delayed ? `${label} · prices delayed ${cfg.delayMinutes} min` : label };
  },

  async getDailyBars(symbol, from, to) {
    if (!tickerBySymbol.has(symbol)) return [];
    return fetchDaily(symbol, from, to);
  },
};

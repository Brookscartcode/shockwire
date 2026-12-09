import type { Timeframe } from "@/config/movers";
import type { Candle, Mover, Quote, Ticker } from "@/lib/types";

export type MoverDirection = "up" | "down";
export type MoverView =
  | "gainers"
  | "active"
  | "unusual_volume"
  | "highs"
  | "trending"
  | "losers"
  | "gap_downs"
  | "lows"
  | "trending_bearish";

export interface MoverQuery {
  direction: MoverDirection;
  timeframe: Timeframe;
  view: MoverView;
  sector?: string;
  capBand?: string;
  minPrice?: number;
  exchange?: string;
  /** Quality filter: price $3+, market cap $300M+, average volume 500k+. */
  quality: boolean;
  limit: number;
}

export type CandleRange = "1D" | "5D" | "1M" | "6M" | "1Y" | "5Y";

/** One regular session, split- and dividend-adjusted. `date` is the exchange-local session date. */
export interface DailyBar {
  date: string;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export interface MarketDataProvider {
  readonly id: string;
  readonly isMock: boolean;
  getQuotes(symbols: string[]): Promise<Quote[]>;
  getMovers(query: MoverQuery): Promise<Mover[]>;
  getCandles(symbol: string, range: CandleRange): Promise<Candle[]>;
  getProfile(symbol: string): Promise<Ticker | null>;
  searchSymbols(query: string, limit?: number): Promise<Ticker[]>;
  listTickers(): Promise<Ticker[]>;
  getEarningsDate(symbol: string): Promise<string | null>;
  getMarketStatus(): Promise<{ open: boolean; label: string }>;
  /** Daily session bars between two exchange-local dates (inclusive), oldest first. Empty when unknown. */
  getDailyBars(symbol: string, from: string, to: string): Promise<DailyBar[]>;
  /** Whether the prices are real history (impacts and backfills are only computed from real history). */
  readonly hasRealHistory: boolean;
}

export interface NewsArticle {
  id: string;
  source: string;
  url: string;
  title: string;
  snippet: string;
  published_at: string;
  tickers?: string[];
  image_url?: string;
  /** Publisher domain, when the provider gives one (used to match the sources reputation list). */
  source_domain?: string;
  /** Provider entity tags with a 0–1 match score, when available. */
  entities?: { symbol: string; score: number }[];
  /** Sample articles are never presented as real news. */
  is_sample?: boolean;
}

export interface NewsProvider {
  readonly id: string;
  readonly isMock: boolean;
  latest(params: { since?: string; tickers?: string[]; topics?: string[]; limit?: number }): Promise<NewsArticle[]>;
}

export interface GeoSignal {
  id: string;
  theme: string;
  lat: number;
  lng: number;
  intensity: number;
  observed_at: string;
}

export interface GeoEventsProvider {
  readonly id: string;
  readonly isMock: boolean;
  signals(params: { since?: string; theme?: string }): Promise<GeoSignal[]>;
}

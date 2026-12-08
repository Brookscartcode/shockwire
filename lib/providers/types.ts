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

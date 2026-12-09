import "server-only";
import type { GeoEventsProvider, MarketDataProvider, NewsProvider } from "./types";
import { massiveMarketData } from "./massive/market";
import { marketauxNews } from "./marketaux/news";
import { mockMarketData } from "./mock/market";
import { mockGeo, mockNews } from "./mock/news";

/**
 * Provider selection (BUILD_PROMPT 11.2). Each real adapter turns on when its key is set: Massive for market
 * data (MASSIVE_API_KEY) and Marketaux for news (MARKETAUX_API_KEY). PROVIDERS=mock forces the seeded demo
 * world (E2E and screenshots). Anything mock shows a "Demo data" badge.
 */
function forceMock(): boolean {
  return process.env.PROVIDERS === "mock";
}

export function marketData(): MarketDataProvider {
  return !forceMock() && process.env.MASSIVE_API_KEY ? massiveMarketData : mockMarketData;
}

export function news(): NewsProvider {
  return !forceMock() && process.env.MARKETAUX_API_KEY ? marketauxNews : mockNews;
}

export function geoEvents(): GeoEventsProvider {
  return mockGeo;
}

export function isDemoData(): boolean {
  return marketData().isMock || news().isMock;
}

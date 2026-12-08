import "server-only";
import type { GeoEventsProvider, MarketDataProvider, NewsProvider } from "./types";
import { mockMarketData } from "./mock/market";
import { mockGeo, mockNews } from "./mock/news";

/**
 * Provider selection. Real adapters arrive in Phase 5; until their env vars are set we use the
 * deterministic mock and the UI shows a "Demo data" badge.
 */
export function marketData(): MarketDataProvider {
  return mockMarketData;
}

export function news(): NewsProvider {
  return mockNews;
}

export function geoEvents(): GeoEventsProvider {
  return mockGeo;
}

export function isDemoData(): boolean {
  return marketData().isMock || news().isMock;
}

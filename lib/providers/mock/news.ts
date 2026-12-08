import type { GeoEventsProvider, NewsProvider } from "@/lib/providers/types";
import { getWorld } from "./world";

export const mockNews: NewsProvider = {
  id: "mock",
  isMock: true,
  async latest({ tickers, limit = 50 }) {
    const world = getWorld(Date.now());
    return world.events
      .flatMap((e) =>
        e.sources.map((s, i) => ({
          id: `${e.id}-a${i}`,
          source: s.name,
          url: s.url,
          title: e.title,
          snippet: e.summary,
          published_at: e.occurredAt,
          tickers: e.tickers.map((t) => t.symbol),
        })),
      )
      .filter((a) => !tickers?.length || a.tickers.some((t) => tickers.includes(t)))
      .slice(0, limit);
  },
};

export const mockGeo: GeoEventsProvider = {
  id: "mock",
  isMock: true,
  async signals() {
    const world = getWorld(Date.now());
    return world.events.slice(0, 30).map((e) => ({
      id: e.id,
      theme: e.category,
      lat: e.lat,
      lng: e.lng,
      intensity: e.severityPredicted / 5,
      observed_at: e.occurredAt,
    }));
  },
};

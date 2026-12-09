import type { GeoEventsProvider, NewsProvider } from "@/lib/providers/types";
import { MS } from "@/lib/utils/time";
import { wireArticles } from "./wire";
import { getWorld } from "./world";

export const mockNews: NewsProvider = {
  id: "mock",
  isMock: true,
  /**
   * With `since` (ingestion), the sample wire: fresh fictional headlines that the pipeline turns into
   * sample events. Without it (explainers), the articles behind the seeded sample events.
   */
  async latest({ since, tickers, limit = 50 }) {
    const now = Date.now();
    if (since) {
      return wireArticles(now, Math.max(Date.parse(since), now - MS.day))
        .filter((a) => !tickers?.length || a.tickers!.some((t) => tickers.includes(t)))
        .slice(0, limit);
    }
    const world = getWorld(now);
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
          is_sample: true,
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

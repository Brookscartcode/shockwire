import { ingest } from "@/config/ingest";
import { categoryIds, type Classification } from "@/lib/ai/schemas";
import type { KnownTickers } from "./types";

/**
 * Last line of defense before anything is saved: tickers must be in our `tickers` table (BUILD_PROMPT 10.1),
 * confident enough, de-duplicated and capped. Severity is clamped and the cluster key normalized.
 */
export function sanitizeClassification(c: Classification, known: KnownTickers): Classification {
  const seen = new Set<string>();
  const tickers = c.tickers
    .map((t) => ({ ...t, symbol: t.symbol.trim().toUpperCase() }))
    .filter((t) => known.has(t.symbol) && t.confidence >= ingest.minTickerConfidence && !seen.has(t.symbol) && seen.add(t.symbol))
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, ingest.maxTickersPerEvent)
    .map((t) => ({ ...t, confidence: Math.round(t.confidence * 100) / 100 }));
  return {
    ...c,
    category: categoryIds.includes(c.category) ? c.category : "geopolitics",
    severity: Math.min(5, Math.max(1, Math.round(c.severity))),
    countries: [...new Set(c.countries.map((x) => x.toUpperCase()).filter((x) => /^[A-Z]{2}$/.test(x)))],
    tickers,
    cluster_key: normalizeKey(c.cluster_key),
  };
}

export function normalizeKey(k: string): string {
  return k.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 80) || "event";
}

/** Whether a classified article should become (or join) an event. */
export function isEventWorthy(c: Classification): boolean {
  return c.market_relevant && c.severity >= ingest.minSeverity && c.tickers.length > 0;
}

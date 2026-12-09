import type { AssetKind } from "@/lib/types";
import type { Classification } from "@/lib/ai/schemas";

export interface KnownTicker {
  symbol: string;
  kind: AssetKind;
  sector: string;
}

export type KnownTickers = Map<string, KnownTicker>;

/** An article as the pipeline sees it (the snippet is in memory only, never stored). */
export interface IngestArticle {
  id: string;
  sourceId: string;
  sourceName: string;
  sourceTier: number;
  url: string | null;
  title: string;
  snippet: string;
  publishedAt: string;
  providerTickers: string[];
  entities: { symbol: string; score: number }[];
  isSample: boolean;
}

export interface ClassifiedArticle extends IngestArticle {
  c: Classification;
  model: string;
  promptVersion: string;
}

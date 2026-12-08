import { z } from "zod";
import { categories, regions } from "@/config/feed";

const categoryIds = categories.map((c) => c.id) as [string, ...string[]];
const regionIds = regions.map((r) => r.id) as [string, ...string[]];
const empty = (v: unknown) => (v === "" || v === null ? undefined : v);

/** Event database filters. Shared by the URL, the API and both search backends. */
export const eventSearchSchema = z.object({
  q: z.preprocess(empty, z.string().trim().max(80).optional()),
  category: z.preprocess(empty, z.enum(categoryIds).optional()),
  region: z.preprocess(empty, z.enum(regionIds).optional()),
  country: z.preprocess(empty, z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).optional()),
  ticker: z.preprocess(empty, z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9.\-]{0,9}$/).optional()),
  sector: z.preprocess(empty, z.string().trim().max(40).optional()),
  minImpact: z.preprocess(empty, z.coerce.number().int().min(1).max(5).default(1)),
  direction: z.preprocess(empty, z.enum(["up", "down"]).optional()),
  minMove: z.preprocess(empty, z.coerce.number().min(0).max(100).default(0)),
  status: z.preprocess(empty, z.enum(["developing", "confirmed"]).optional()),
  from: z.preprocess(empty, z.iso.date().optional()),
  to: z.preprocess(empty, z.iso.date().optional()),
  sort: z.preprocess(empty, z.enum(["relevance", "newest", "move", "impact"]).default("newest")),
  page: z.preprocess(empty, z.coerce.number().int().min(0).max(200).default(0)),
});

export type EventSearch = z.infer<typeof eventSearchSchema>;

export interface EventSearchRow {
  id: string;
  slug: string;
  title: string;
  category: string;
  region: string;
  countries: string[];
  occurredAt: string;
  severityPredicted: 1 | 2 | 3 | 4 | 5;
  severityMeasured: 1 | 2 | 3 | 4 | 5 | null;
  status: "developing" | "confirmed";
  isSample: boolean;
  greatestHit: boolean;
  /** Up to three linked tickers, biggest move first. */
  tickers: { symbol: string; movePct: number }[];
}

export interface EventSearchResult {
  rows: EventSearchRow[];
  total: number;
  /** Events outside the plan's window, not counted in total. */
  lockedCount: number;
  windowDays: number | null;
  tookMs: number;
  backend: "postgres" | "memory";
}

export function searchParamsToRecord(sp: URLSearchParams): Record<string, string> {
  return Object.fromEntries([...sp.entries()].filter(([, v]) => v !== ""));
}

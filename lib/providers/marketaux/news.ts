import "server-only";
import { providerSettings } from "@/config/providers";
import { getJson } from "../http";
import type { NewsArticle, NewsProvider } from "../types";

/**
 * Marketaux news (https://www.marketaux.com/documentation). Articles come tagged with entities and match
 * scores. We keep the headline, link, publisher and tags; the snippet is only used for classification.
 */

const cfg = providerSettings.marketaux;

interface MxEntity { symbol: string; type?: string; country?: string; match_score?: number }
interface MxArticle {
  uuid: string;
  title: string;
  description?: string;
  snippet?: string;
  url: string;
  image_url?: string;
  published_at: string;
  source: string;
  entities?: MxEntity[];
}
interface MxResponse { meta?: { found: number; returned: number; limit: number; page: number }; data: MxArticle[] }

/** Marketaux accepts UTC times as Y-m-d\TH:i:s (no zone suffix). */
export function marketauxTime(iso: string): string {
  return new Date(iso).toISOString().slice(0, 19);
}

export function fromMarketaux(a: MxArticle): NewsArticle {
  const entities = (a.entities ?? [])
    .filter((e) => e.symbol && (e.match_score ?? 0) >= cfg.minMatchScore && (!e.country || e.country === "us"))
    .map((e) => ({ symbol: e.symbol.toUpperCase(), score: Math.min(1, (e.match_score ?? 0) / 100) }));
  return {
    id: a.uuid,
    source: a.source,
    source_domain: a.source,
    url: a.url,
    title: a.title,
    snippet: [a.description, a.snippet].filter(Boolean).join(" ").slice(0, 600),
    published_at: new Date(a.published_at).toISOString(),
    tickers: [...new Set(entities.map((e) => e.symbol))],
    entities,
    image_url: a.image_url,
  };
}

export const marketauxNews: NewsProvider = {
  id: "marketaux",
  isMock: false,
  async latest({ since, tickers, limit = cfg.pageLimit }) {
    const token = process.env.MARKETAUX_API_KEY;
    if (!token) throw new Error("MARKETAUX_API_KEY is not set");
    const out: NewsArticle[] = [];
    for (let page = 1; page <= cfg.maxPages && out.length < limit; page++) {
      const u = new URL("/v1/news/all", cfg.baseUrl);
      u.searchParams.set("api_token", token);
      u.searchParams.set("language", cfg.language);
      u.searchParams.set("countries", cfg.countries);
      u.searchParams.set("must_have_entities", "true");
      u.searchParams.set("limit", String(Math.min(cfg.pageLimit, limit)));
      u.searchParams.set("page", String(page));
      if (since) u.searchParams.set("published_after", marketauxTime(since));
      if (tickers?.length) {
        u.searchParams.set("symbols", tickers.join(","));
        u.searchParams.set("filter_entities", "true");
      }
      const r = await getJson<MxResponse>("marketaux", u.toString(), { redact: "api_token" });
      out.push(...r.data.map(fromMarketaux));
      if (!r.meta || r.data.length === 0 || r.meta.page * r.meta.limit >= r.meta.found) break;
    }
    return out.slice(0, limit);
  },
};

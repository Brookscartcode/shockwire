import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { aiModels } from "@/config/ai";
import { sectorEtfs } from "@/config/impact";
import { asService, hasDatabase } from "@/lib/db";
import { marketData, news } from "@/lib/providers";
import { MS } from "@/lib/utils/time";
import { anthropic } from "./client";
import { explainPrompt } from "./prompts/explain";
import { explainerSchema, type ExplainerOutput } from "./schemas";

/**
 * "Why it's moving" with the smart model (BUILD_PROMPT 10.2). Inputs are only the ticker's tagged
 * headlines from the last 48 hours, its move, the sector ETF and S&P 500 moves, and the earnings date.
 * Every cited article id is checked against the inputs. Cached per ticker for 15 minutes.
 */

export interface Explainer extends ExplainerOutput {
  symbol: string;
  sources: { id: string; title: string; source: string; url: string | null }[];
  model: string;
  promptVersion: string;
}

const BUCKET_MS = 15 * MS.minute;

async function taggedArticles(symbol: string, nowMs: number) {
  if (hasDatabase()) {
    const rows = await asService(async (c) =>
      (
        await c.query<{ id: string; title: string; name: string; url: string | null; published_at: Date }>(
          `select a.id, a.title, s.name, a.url, a.published_at from public.news_articles a join public.sources s on s.id = a.source_id
            where $1 = any(a.provider_tickers) and a.published_at > $2 order by a.published_at desc limit 12`,
          [symbol, new Date(nowMs - 48 * MS.hour)],
        )
      ).rows,
    );
    if (rows.length) return rows.map((r) => ({ id: r.id, title: r.title, source: r.name, url: r.url, published_at: r.published_at.toISOString() }));
  }
  const list = await news().latest({ tickers: [symbol], limit: 12 });
  return list.filter((a) => Date.parse(a.published_at) > nowMs - 48 * MS.hour).map((a) => ({ id: a.id, title: a.title, source: a.source, url: a.url || null, published_at: a.published_at }));
}

export async function explainMove(symbol: string, nowMs = Date.now()): Promise<Explainer | null> {
  const client = anthropic();
  if (!client) return null;
  const bucket = new Date(Math.floor(nowMs / BUCKET_MS) * BUCKET_MS);
  if (hasDatabase()) {
    const hit = await asService((c) => c.query<{ payload: Explainer }>("select payload from public.explainers where symbol = $1 and bucket = $2", [symbol, bucket]));
    if (hit.rows[0]) return hit.rows[0].payload;
  }
  const md = marketData();
  const profile = await md.getProfile(symbol);
  if (!profile) return null;
  const etf = sectorEtfs[profile.sector];
  const quotes = await md.getQuotes([symbol, "SPY", ...(etf && etf !== symbol ? [etf] : [])]);
  const q = (s: string) => quotes.find((x) => x.symbol === s);
  const articles = await taggedArticles(symbol, nowMs);
  const inputs = {
    ticker: { symbol, name: profile.name, sector: profile.sector, move_pct: q(symbol)?.changePct ?? null, price: q(symbol)?.price ?? null, delayed: q(symbol)?.delayed ?? true },
    sector_etf: etf ? { symbol: etf, move_pct: q(etf)?.changePct ?? null } : null,
    sp500: { symbol: "SPY", move_pct: q("SPY")?.changePct ?? null },
    earnings_date: await md.getEarningsDate(symbol),
    articles: articles.map((a) => ({ id: a.id, headline: a.title, publisher: a.source, published_at: a.published_at })),
  };
  const ids = new Set(articles.map((a) => a.id));
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await client.beta.messages.parse({
        model: aiModels.smart,
        max_tokens: 1500,
        output_config: { effort: "low", format: betaZodOutputFormat(explainerSchema) },
        system: explainPrompt.system,
        messages: [{ role: "user", content: `<inputs>\n${JSON.stringify(inputs)}\n</inputs>\n\nExplain today's move.` }],
      });
      if (r.stop_reason === "refusal" || !r.parsed_output) continue;
      const out = r.parsed_output;
      // Drop any citation we didn't supply, and any news driver left with no citation.
      const drivers = out.drivers.map((d) => ({ ...d, article_ids: d.article_ids.filter((id) => ids.has(id)) })).filter((d) => d.type !== "news" || d.article_ids.length > 0);
      const cited = new Set(drivers.flatMap((d) => d.article_ids));
      const status = out.status === "catalyst_found" && !drivers.some((d) => d.type === "news") ? "no_clear_catalyst" : out.status;
      const result: Explainer = {
        ...out,
        status,
        drivers,
        symbol,
        sources: articles.filter((a) => cited.has(a.id)).map((a) => ({ id: a.id, title: a.title, source: a.source, url: a.url })),
        model: r.model,
        promptVersion: explainPrompt.version,
      };
      if (hasDatabase()) {
        await asService((c) =>
          c.query("insert into public.explainers (symbol, bucket, payload, model, prompt_version) values ($1, $2, $3, $4, $5) on conflict do nothing", [symbol, bucket, JSON.stringify(result), r.model, explainPrompt.version]),
        );
      }
      return result;
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) break;
      console.warn("explainer attempt failed", attempt + 1, e instanceof Error ? e.message : e);
    }
  }
  return null;
}

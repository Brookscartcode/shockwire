import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { aiModels } from "@/config/ai";
import { ingest } from "@/config/ingest";
import { anthropic } from "@/lib/ai/client";
import { classifyPrompt } from "@/lib/ai/prompts/classify";
import { classificationBatchSchema, type Classification } from "@/lib/ai/schemas";
import { ruleClassify } from "./rules";
import { sanitizeClassification } from "./validate";
import type { ClassifiedArticle, IngestArticle, KnownTickers } from "./types";

const RULES = { model: "rules", promptVersion: "rules-v1" } as const;

/**
 * Classify articles with the fast model in batches (structured output, Zod-validated, one retry), falling
 * back to the rules per article. Every result is sanitized against the known tickers before it's returned.
 */
export async function classifyArticles(articles: IngestArticle[], known: KnownTickers): Promise<ClassifiedArticle[]> {
  const client = anthropic();
  const out: ClassifiedArticle[] = [];
  for (let i = 0; i < articles.length; i += ingest.classifyBatch) {
    const batch = articles.slice(i, i + ingest.classifyBatch);
    const ai = client ? await classifyBatch(client, batch) : null;
    for (const a of batch) {
      const hit = ai?.results.get(a.id);
      const c = hit ?? ruleClassify(a, known);
      const meta = hit ? { model: ai!.model, promptVersion: classifyPrompt.version } : RULES;
      out.push({ ...a, c: sanitizeClassification(c, known), ...meta });
    }
  }
  return out;
}

async function classifyBatch(client: Anthropic, batch: IngestArticle[]): Promise<{ results: Map<string, Classification>; model: string } | null> {
  const payload = batch.map((a) => ({
    article_id: a.id,
    publisher: a.sourceName,
    published_at: a.publishedAt,
    headline: a.title,
    snippet: a.snippet,
    tickers: a.providerTickers,
  }));
  const ids = new Set(batch.map((a) => a.id));
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await client.beta.messages.parse({
        model: aiModels.fast,
        max_tokens: 1200 * batch.length,
        output_config: { format: betaZodOutputFormat(classificationBatchSchema) },
        system: classifyPrompt.system,
        messages: [{ role: "user", content: `<articles>\n${JSON.stringify(payload)}\n</articles>\n\nClassify every article.` }],
      });
      if (response.stop_reason === "refusal" || !response.parsed_output) continue;
      const results = new Map(response.parsed_output.results.filter((r) => ids.has(r.article_id)).map((r) => [r.article_id, r]));
      return { results, model: response.model };
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) break;
      console.warn("classifier attempt failed", attempt + 1, e instanceof Error ? e.message : e);
    }
  }
  return null;
}

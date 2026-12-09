import { z } from "zod";
import { coachTags, coachVerdicts, moderationReasons } from "@/config/ai";
import type { CoachReview } from "@/lib/types";

/**
 * Output schemas for the AI features (BUILD_PROMPT 10.3, 10.4). The model returns snake_case JSON that
 * matches these; every response is validated before it is stored or shown.
 */

const verdictIds = coachVerdicts.map((v) => v.id) as [CoachReview["verdict"], ...CoachReview["verdict"][]];

const text = (max: number) => z.string().min(1).max(max);

export const coachOutputSchema = z.object({
  verdict: z.enum(verdictIds),
  headline: text(90),
  went_right: z.array(text(240)).min(1).max(3),
  to_improve: z.array(text(240)).min(1).max(3),
  risk_check: z.object({
    sizing: text(240),
    exit_plan: text(240),
    concentration: text(240),
  }),
  event_context: z.array(z.object({ event_id: z.string().min(1).max(80), note: text(240) })).max(5),
  lesson: text(140),
  tags: z.array(z.enum(coachTags)).max(6),
});
export type CoachOutput = z.infer<typeof coachOutputSchema>;

export function toCoachReview(o: CoachOutput): CoachReview {
  return {
    verdict: o.verdict,
    headline: o.headline,
    wentRight: o.went_right,
    toImprove: o.to_improve,
    riskCheck: { sizing: o.risk_check.sizing, exitPlan: o.risk_check.exit_plan, concentration: o.risk_check.concentration },
    eventContext: o.event_context.map((e) => ({ eventId: e.event_id, note: e.note })),
    lesson: o.lesson,
    tags: [...new Set(o.tags)],
  };
}

export function fromCoachReview(r: CoachReview): CoachOutput {
  return {
    verdict: r.verdict,
    headline: r.headline,
    went_right: r.wentRight,
    to_improve: r.toImprove,
    risk_check: { sizing: r.riskCheck.sizing, exit_plan: r.riskCheck.exitPlan, concentration: r.riskCheck.concentration },
    event_context: r.eventContext.map((e) => ({ event_id: e.eventId, note: e.note })),
    lesson: r.lesson,
    tags: r.tags as CoachOutput["tags"],
  };
}

/** Stored reviews are re-validated when read, so a bad row can't break a page. */
export const coachReviewSchema = z.object({
  verdict: z.enum(verdictIds),
  headline: z.string(),
  wentRight: z.array(z.string()),
  toImprove: z.array(z.string()),
  riskCheck: z.object({ sizing: z.string(), exitPlan: z.string(), concentration: z.string() }),
  eventContext: z.array(z.object({ eventId: z.string(), note: z.string() })),
  lesson: z.string(),
  tags: z.array(z.string()),
});

export const moderationOutputSchema = z.object({
  action: z.enum(["allow", "review", "block"]),
  reasons: z.array(z.enum(moderationReasons)).max(4),
  note: z.string().max(200),
});
export type ModerationOutput = z.infer<typeof moderationOutputSchema>;
export type ModerationReason = (typeof moderationReasons)[number];

// ---------- Ingestion classifier (BUILD_PROMPT 10.1) ----------

export const categoryIds = ["conflict", "geopolitics", "energy", "macro_rates", "trade_policy", "earnings", "tech", "commodities", "elections", "disasters", "health"] as const;
export const relationIds = ["direct", "sector", "supplier", "competitor", "commodity_proxy"] as const;

export const classificationSchema = z.object({
  article_id: z.string().min(1).max(120),
  market_relevant: z.boolean(),
  category: z.enum(categoryIds),
  event_type: text(60),
  region: z.enum(["north_america", "europe", "middle_east", "asia_pacific", "latin_america", "africa", "global"]),
  countries: z.array(z.string().regex(/^[A-Z]{2}$/)).max(8),
  severity: z.number().int().min(1).max(5),
  severity_reason: text(240),
  tickers: z.array(z.object({ symbol: z.string().min(1).max(10), relation: z.enum(relationIds), confidence: z.number().min(0).max(1) })).max(10),
  sectors: z.array(text(40)).max(6),
  summary: text(400),
  why_it_matters: text(300),
  status_hint: z.enum(["confirmed", "developing"]),
  cluster_key: text(80),
});
export type Classification = z.infer<typeof classificationSchema>;

export const classificationBatchSchema = z.object({ results: z.array(classificationSchema).max(20) });

// ---------- "Why it's moving" (BUILD_PROMPT 10.2) ----------

export const explainerSchema = z.object({
  status: z.enum(["catalyst_found", "no_clear_catalyst"]),
  summary: text(280),
  drivers: z
    .array(z.object({ type: z.enum(["news", "sector", "market", "earnings", "other"]), text: text(240), article_ids: z.array(z.string().min(1).max(120)).max(6) }))
    .max(4),
  market_context: text(240),
});
export type ExplainerOutput = z.infer<typeof explainerSchema>;

// ---------- Daily Briefing intro (BUILD_PROMPT 10.5) ----------

export const briefingIntroSchema = z.object({ intro: text(220) });

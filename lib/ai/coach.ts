import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { aiLimits, aiModels } from "@/config/ai";
import type { CoachReview } from "@/lib/types";
import { anthropic } from "./client";
import { cannedCoachReview, type CoachInput } from "./coach-input";
import { coachPrompt } from "./prompts/coach";
import { coachOutputSchema, toCoachReview } from "./schemas";

export interface CoachResult {
  review: CoachReview;
  model: string;
  promptVersion: string;
  isCanned: boolean;
}

/** Review one trade. Uses the smart model when a key is set; otherwise the rule-based coach. */
export async function reviewTrade(input: CoachInput): Promise<CoachResult> {
  const client = anthropic();
  if (!client) return canned(input);

  const knownEvents = new Set(input.events.map((e) => e.id));
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await client.beta.messages.parse({
        model: aiModels.smart,
        max_tokens: aiLimits.coachMaxTokens,
        // On a policy decline, the API re-runs the request on a fallback model it picks.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "medium", format: betaZodOutputFormat(coachOutputSchema) },
        system: coachPrompt.system,
        messages: [{ role: "user", content: `<trade>\n${JSON.stringify(input)}\n</trade>\n\nReview this trade.` }],
      });
      if (response.stop_reason === "refusal" || !response.parsed_output) continue;
      const review = toCoachReview(response.parsed_output);
      // Never show event links the model wasn't given.
      review.eventContext = review.eventContext.filter((e) => knownEvents.has(e.eventId));
      return { review, model: response.model, promptVersion: coachPrompt.version, isCanned: false };
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) break;
      console.warn("AI Coach attempt failed", attempt + 1, e instanceof Error ? e.message : e);
    }
  }
  // Degrade gracefully: the rule-based review, clearly labeled as such in the UI.
  return canned(input);
}

function canned(input: CoachInput): CoachResult {
  return { review: cannedCoachReview(input), model: "rules", promptVersion: coachPrompt.version, isCanned: true };
}

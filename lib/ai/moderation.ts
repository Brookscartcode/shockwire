import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { aiLimits, aiModels } from "@/config/ai";
import { screen, stricter, type ModerationContext, type ModerationDecision } from "@/lib/moderation/heuristics";
import { anthropic } from "./client";
import { moderationPrompt } from "./prompts/moderation";
import { moderationOutputSchema } from "./schemas";

/**
 * Moderate a post or comment: heuristics first, then the fast model when a key is set.
 * A heuristic block is final; otherwise the stricter decision wins. If the AI call fails, the
 * heuristic decision stands, so moderation never blocks posting on an outage.
 */
export async function moderate(text: string, ctx: ModerationContext): Promise<ModerationDecision> {
  const heuristic = screen(text, ctx);
  const client = anthropic();
  if (!client || heuristic.action === "block" || !text.trim()) return heuristic;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await client.beta.messages.parse({
        model: aiModels.fast,
        max_tokens: aiLimits.moderationMaxTokens,
        output_config: { effort: "low", format: betaZodOutputFormat(moderationOutputSchema) },
        system: moderationPrompt.system,
        messages: [{ role: "user", content: `<content>\n${text}\n</content>` }],
      });
      const out = response.parsed_output;
      if (response.stop_reason === "refusal" || !out) continue;
      return stricter(heuristic, {
        action: out.action,
        reasons: out.reasons,
        note: out.note,
        score: heuristic.score,
        source: "ai",
        model: response.model,
      });
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) break;
      console.warn("Moderation attempt failed", attempt + 1, e instanceof Error ? e.message : e);
    }
  }
  return heuristic;
}

export { moderationPrompt };

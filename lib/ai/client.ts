import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { aiLimits } from "@/config/ai";

/**
 * The Anthropic client, or null when no key is set (the app then uses rule-based fallbacks).
 * Only an explicit ANTHROPIC_API_KEY turns AI on, so a developer's local sign-in never bills by accident.
 */
declare global {
  var __swAnthropic: Anthropic | undefined;
}

export function aiConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

export function anthropic(): Anthropic | null {
  if (!aiConfigured()) return null;
  globalThis.__swAnthropic ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: aiLimits.timeoutMs, maxRetries: 2 });
  return globalThis.__swAnthropic;
}

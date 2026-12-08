import { moderationRules as rules } from "@/config/ai";
import type { ModerationReason } from "@/lib/ai/schemas";

/**
 * Heuristic pre-screen (BUILD_PROMPT 6.5): new account, links, a small-cap ticker with promotional
 * language, signal selling, referral spam, contact details and repeated text. Runs on every post and
 * comment, with or without an AI key; the AI check can only make a decision stricter.
 */

export interface ModerationContext {
  /** Market cap of the post's ticker, if it has one. */
  tickerMarketCap: number | null;
  accountAgeDays: number;
  level: number;
  /** The author's recent posts and comments, for repeated-text checks. */
  recentTexts: string[];
  newAccountDays: number;
}

export interface ModerationDecision {
  action: "allow" | "review" | "block";
  reasons: ModerationReason[];
  note: string;
  score: number;
  source: "heuristics" | "ai";
  model?: string;
}

const PROMO = [
  /to the moon/i,
  /\b\d{2,4}\s?x\b/i,
  /\b(10|ten)[- ]?bagger/i,
  /guaranteed?\s+(gains?|returns?|profits?|money)/i,
  /can'?t (lose|miss|go wrong)/i,
  /easy money/i,
  /free money/i,
  /load (up|the boat)/i,
  /next (big thing|tesla|nvidia|nvda)/i,
  /(squeeze|rocket|moon) (is )?(coming|incoming|imminent)/i,
  /🚀/u,
];
const URGENCY = [/\b(buy|get in) (now|today|before)\b/i, /don'?t miss/i, /last chance/i, /before it'?s too late/i, /\bact fast\b/i, /\bhurry\b/i];
const SIGNALS = [
  /\bdm (me|for)\b/i,
  /message me (for|to)/i,
  /\b(telegram|whatsapp|discord|signal app)\b.*\b(group|channel|signals?|picks|alerts)\b/i,
  /\b(signals?|picks|alerts) (group|channel|service)\b/i,
  /\bpaid (group|signals?|picks|channel)\b/i,
  /\bjoin my (group|channel|discord|telegram)\b/i,
];
const REFERRAL = [/referral (code|link)/i, /use my (code|link)/i, /sign up (with|using) my/i, /\bpromo code\b/i];
const LINK = /\bhttps?:\/\/|\bwww\.|\b[a-z0-9-]+\.(com|io|net|gg|me|ly|xyz)\b/i;
// Phone numbers need phone formatting (+country code, or 3-3-4 groups); bare digit runs are prices and volumes.
const CONTACT = [/(?:\+\d{1,3}[\s.-]?)\(?\d{2,4}\)?[\s.-]?\d{3}[\s.-]?\d{3,4}\b/, /(?:^|[^\d.])\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/, /\b[\w.+-]+@[\w-]+\.[\w.]{2,}\b/];

const normalize = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

export function hasLink(text: string): boolean {
  return LINK.test(text);
}

export function screen(text: string, ctx: ModerationContext): ModerationDecision {
  const w = rules.weights;
  let score = 0;
  const reasons = new Set<ModerationReason>();
  const notes: string[] = [];

  const promoHits = PROMO.filter((r) => r.test(text)).length;
  const urgencyHits = URGENCY.filter((r) => r.test(text)).length;
  const smallCap = ctx.tickerMarketCap !== null && ctx.tickerMarketCap < rules.smallCapMaxUsd;
  if (promoHits) {
    score += w.promoPhrase * promoHits + w.urgency * urgencyHits;
    if (smallCap) score += w.promoOnSmallCap;
    reasons.add("pump_promotion");
    notes.push(smallCap ? "Promotional language about a small-cap stock." : "Promotional language.");
  } else if (urgencyHits >= 2) {
    score += w.urgency * urgencyHits;
    reasons.add("pump_promotion");
    notes.push("Urgent buy language.");
  }
  if (SIGNALS.some((r) => r.test(text))) {
    score += w.signalSelling;
    reasons.add("signal_selling");
    notes.push("Selling signals or moving people to private chats.");
  }
  if (REFERRAL.some((r) => r.test(text))) {
    score += w.referralSpam;
    reasons.add("spam");
    notes.push("Referral or promo codes.");
  }
  if (CONTACT.some((r) => r.test(text))) {
    score += w.contactInfo;
    reasons.add("personal_info");
    notes.push("Contains a phone number or email address.");
  }
  if (hasLink(text)) score += w.link;
  const mine = normalize(text);
  if (mine.length > 20 && ctx.recentTexts.some((t) => normalize(t) === mine)) {
    score += w.repeatedText;
    reasons.add("spam");
    notes.push("Same text posted recently.");
  }
  // New accounts get less benefit of the doubt, but only once something else looks off.
  if (score > 0 && ctx.accountAgeDays < ctx.newAccountDays) score += w.newAccount;

  const action = score >= rules.blockAt ? "block" : score >= rules.reviewAt ? "review" : "allow";
  return { action, reasons: action === "allow" ? [] : [...reasons], note: notes.join(" ") || "No issues found.", score, source: "heuristics" };
}

const rank = { allow: 0, review: 1, block: 2 } as const;

/** The stricter of two decisions wins; reasons are merged. */
export function stricter(a: ModerationDecision, b: ModerationDecision): ModerationDecision {
  const top = rank[b.action] > rank[a.action] ? b : a;
  const reasons = [...new Set([...a.reasons, ...b.reasons])].filter(() => top.action !== "allow");
  return { ...top, reasons, note: [a.note, b.note].filter((n) => n && n !== "No issues found.").join(" ") || top.note };
}

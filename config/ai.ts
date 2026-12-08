/** AI features (BUILD_PROMPT 10). Model ids come from env so they can move without a deploy. */
export const aiModels = {
  /** Classification, summaries and moderation. */
  fast: process.env.AI_MODEL_FAST || "claude-haiku-5-5",
  /** AI Coach, explainers and playbooks. */
  smart: process.env.AI_MODEL_SMART || "claude-sonnet-5-5",
} as const;

export const aiLimits = {
  coachMaxTokens: 4000,
  moderationMaxTokens: 600,
  /** Price history sent to the coach: at most this many daily candles around the holding period. */
  coachMaxCandles: 40,
  /** Database events touching the ticker during the holding period. */
  coachMaxEvents: 8,
  timeoutMs: 45_000,
} as const;

export const coachVerdicts = [
  { id: "skilled_win", label: "Skilled win" },
  { id: "lucky_win", label: "Lucky win" },
  { id: "unlucky_loss", label: "Unlucky loss" },
  { id: "avoidable_loss", label: "Avoidable loss" },
  { id: "breakeven", label: "Breakeven" },
  { id: "too_early", label: "Too early to tell" },
] as const;

export const coachTags = [
  "fomo",
  "chased_entry",
  "no_stop",
  "good_stop",
  "sized_right",
  "oversized",
  "thesis_played_out",
  "news_shock",
  "held_through_earnings",
  "took_profits",
  "revenge_trade",
  "patience",
] as const;

export const coachTagLabels: Record<(typeof coachTags)[number], string> = {
  fomo: "FOMO",
  chased_entry: "Chased entry",
  no_stop: "No stop",
  good_stop: "Good stop",
  sized_right: "Sized right",
  oversized: "Oversized",
  thesis_played_out: "Thesis played out",
  news_shock: "News shock",
  held_through_earnings: "Held through earnings",
  took_profits: "Took profits",
  revenge_trade: "Revenge trade",
  patience: "Patience",
};

/** Rule thresholds the no-key coach and the risk check use. */
export const coachRules = {
  breakevenPct: 0.5,
  oversizedPct: 10,
  sizedRightPct: 5,
} as const;

export const moderationReasons = [
  "spam",
  "pump_promotion",
  "signal_selling",
  "harassment",
  "hate",
  "personal_info",
  "graphic_violence",
  "misinformation_risk",
] as const;

/** Heuristic moderation (BUILD_PROMPT 6.5, 10.4). Scores add up; thresholds decide the action. */
export const moderationRules = {
  smallCapMaxUsd: 2e9,
  reviewAt: 3,
  blockAt: 6,
  weights: {
    promoPhrase: 2,
    promoOnSmallCap: 3,
    urgency: 1,
    signalSelling: 6,
    referralSpam: 4,
    contactInfo: 3,
    repeatedText: 3,
    newAccount: 1,
    link: 1,
  },
} as const;

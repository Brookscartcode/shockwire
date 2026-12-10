/** Feed ranking and cadence (BUILD_PROMPT 4.1). */
export const forYouWeights = {
  impact: 0.35,
  personalRelevance: 0.25,
  recency: 0.2,
  qualityEngagement: 0.1,
  novelty: 0.1,
} as const;

export const recencyHalfLifeHours = 6;
/** Never more than this many cards in a row from one category. */
export const maxSameCategoryRun = 2;

export const interstitials = {
  /** A Market pulse or Playbook card about every N event cards. */
  everyN: 7,
  /** Free plan: at most one sponsored card per N cards (BUILD_PROMPT 9.4). */
  sponsoredEveryN: 10,
  /** Free plan: at most one Pro upsell per N cards (BUILD_PROMPT 9.2). */
  upsellEveryN: 15,
} as const;

export const prefetchAhead = 5;

export const categories = [
  { id: "conflict", label: "Conflict" },
  { id: "geopolitics", label: "Geopolitics" },
  { id: "energy", label: "Energy" },
  { id: "macro_rates", label: "Macro and rates" },
  { id: "trade_policy", label: "Trade and policy" },
  { id: "earnings", label: "Earnings" },
  { id: "tech", label: "Tech" },
  { id: "commodities", label: "Commodities" },
  { id: "elections", label: "Elections" },
  { id: "disasters", label: "Disasters" },
  { id: "health", label: "Health" },
] as const;

export type CategoryId = (typeof categories)[number]["id"];

/** Filter chips shown in the feed, in order. */
export const feedFilterChips: readonly ("for_you" | "all" | CategoryId)[] = [
  "for_you",
  "all",
  "conflict",
  "geopolitics",
  "energy",
  "macro_rates",
  "trade_policy",
  "earnings",
  "tech",
  "commodities",
  "elections",
];

export const regions = [
  { id: "north_america", label: "North America" },
  { id: "europe", label: "Europe" },
  { id: "middle_east", label: "Middle East" },
  { id: "asia_pacific", label: "Asia-Pacific" },
  { id: "latin_america", label: "Latin America" },
  { id: "africa", label: "Africa" },
  { id: "global", label: "Global" },
] as const;

export type RegionId = (typeof regions)[number]["id"];

/** Hotspots replay: how far back it goes and how fast Play sweeps. */
export const replay = {
  days: 7,
  hoursPerTick: 2,
  tickMs: 60,
} as const;

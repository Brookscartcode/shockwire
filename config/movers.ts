/** Movers lists (BUILD_PROMPT 5). */
export const qualityFilter = {
  minPrice: 3,
  minMarketCap: 300_000_000,
  minAvgVolume: 500_000,
} as const;

export const momentumWeights = {
  move: 0.4,
  relativeVolume: 0.25,
  trend: 0.25,
  catalyst: 0.1,
} as const;

export const timeframes = ["1D", "1W", "1M", "YTD"] as const;
export type Timeframe = (typeof timeframes)[number];

export const boomingViews = [
  { id: "gainers", label: "Top gainers" },
  { id: "active", label: "Most active" },
  { id: "unusual_volume", label: "Unusual volume" },
  { id: "highs", label: "New 52-week highs" },
  { id: "trending", label: "Trending on Shockwire" },
] as const;

export const decliningViews = [
  { id: "losers", label: "Top losers" },
  { id: "gap_downs", label: "Biggest gap-downs" },
  { id: "lows", label: "New 52-week lows" },
  { id: "trending_bearish", label: "Trending bearish" },
] as const;

export const marketCapBands = [
  { id: "all", label: "Any size", min: 0, max: Infinity },
  { id: "mega", label: "Mega ($200B+)", min: 200e9, max: Infinity },
  { id: "large", label: "Large ($10B–200B)", min: 10e9, max: 200e9 },
  { id: "mid", label: "Mid ($2B–10B)", min: 2e9, max: 10e9 },
  { id: "small", label: "Small (under $2B)", min: 0, max: 2e9 },
] as const;

/** Free plan sees this many rows; paid plans see `paidRows` (BUILD_PROMPT 9.1). */
export const freeRows = 10;
export const paidRows = 100;
/** Sponsored row sits below this rank (BUILD_PROMPT 9.4). */
export const sponsoredRowAfterRank = 5;

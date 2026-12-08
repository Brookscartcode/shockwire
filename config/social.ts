/** The Floor (BUILD_PROMPT 6). */
export const reactions = [
  { id: "called_it", label: "Called it" },
  { id: "smart_risk", label: "Smart risk" },
  { id: "lucky", label: "Lucky" },
  { id: "rough_one", label: "Rough one" },
  { id: "great_lesson", label: "Great lesson" },
  { id: "fire", label: "Fire" },
] as const;
export type ReactionId = (typeof reactions)[number]["id"];

export const emotionTags = [
  { id: "fomo", label: "FOMO" },
  { id: "conviction", label: "Conviction" },
  { id: "revenge", label: "Revenge trade" },
  { id: "patience", label: "Patience" },
  { id: "fear", label: "Fear" },
  { id: "discipline", label: "Discipline" },
  { id: "boredom", label: "Boredom" },
] as const;
export type EmotionTag = (typeof emotionTags)[number]["id"];

export const floorFeeds = [
  { id: "for_you", label: "For you" },
  { id: "following", label: "Following" },
  { id: "wins", label: "Wins" },
  { id: "losses", label: "Losses" },
  { id: "lessons", label: "Lessons" },
] as const;
export type FloorFeedId = (typeof floorFeeds)[number]["id"];

export const leaderboard = {
  minClosedTrades: 5,
  rows: 10,
  /** score = average return per closed trade − lossPenalty × |largest single loss| */
  lossPenalty: 0.5,
} as const;

export const newAccount = { linkBlockDays: 7, linkUnlockLevel: 3 } as const;

/** Trade tickets (BUILD_PROMPT 6.1). */
export const tickets = {
  /** Without option-chain data, option P/L is estimated from the underlying with this leverage, floored at −100%. */
  optionLeverage: 8,
  /** A price this far outside the day's high–low range (as a fraction) gets the "outside the day's range" flag. */
  rangeTolerance: 0.0005,
  maxEntryDaysAgo: 365,
} as const;

/** Floor feed: how many recent posts are ranked per request. */
export const floorFeed = { window: 200, pageSize: 30 } as const;

/** Rate limits per user (BUILD_PROMPT 11.6). New accounts get the tighter numbers. */
export const floorLimits = {
  postsPerHour: 10,
  newAccountPostsPerHour: 3,
  commentsPerMinute: 6,
  reactionsPerMinute: 60,
  reportsPerHour: 20,
  aiReviewsPerMinute: 3,
  /** "New account" for rate limits and link rules. */
  newAccountDays: 7,
} as const;

export const reportReasons = [
  { id: "pump_promotion", label: "Pump-and-dump or paid promotion" },
  { id: "signal_selling", label: "Selling signals or \"DM me\"" },
  { id: "spam", label: "Spam or referral links" },
  { id: "harassment", label: "Harassment or hate" },
  { id: "personal_info", label: "Personal information" },
  { id: "graphic_violence", label: "Graphic violence" },
  { id: "misinformation_risk", label: "False or misleading" },
] as const;
export type ReportReason = (typeof reportReasons)[number]["id"];

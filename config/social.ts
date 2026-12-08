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

export const leaderboard = {
  minClosedTrades: 5,
  /** score = average return per closed trade − lossPenalty × |largest single loss| */
  lossPenalty: 0.5,
} as const;

export const newAccount = { linkBlockDays: 7, linkUnlockLevel: 3 } as const;

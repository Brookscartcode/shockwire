/** The internal ad server and affiliate links (BUILD_PROMPT 9.4). Free plan and guests only. */
export const ads = {
  /** The first sponsored feed card appears after this many cards. */
  feedFirstAfter: 6,
  /** Sponsored row in movers lists: placed below this rank. */
  moversAfterRank: 5,
  /** Brand safety: never directly before or after a card in these categories or at this impact or above. */
  brandSafety: { blockedCategories: ["conflict"] as string[], maxNeighbourImpact: 3 },
  /** Anonymous viewers get a random id in this cookie, for frequency caps only. */
  viewerCookie: "sw_av",
  viewerCookieDays: 180,
  label: "Sponsored",
} as const;

export const affiliates = {
  disclosure: "We may earn a commission.",
} as const;

export const adPlacements = ["feed", "movers", "briefing"] as const;
export type AdPlacement = (typeof adPlacements)[number];

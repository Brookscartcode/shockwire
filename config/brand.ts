/**
 * Every user-facing product name reads from here. Rename the product in one place.
 */
export const brand = {
  name: "SHOCKWIRE",
  /** Used in sentence-case contexts, e.g. "Trending on Shockwire". */
  displayName: "Shockwire",
  promise: "See what the world does to the market.",
  description:
    "World events, measured. A live database of how markets reacted to wars, sanctions, elections, central banks and supply shocks.",
  floorName: "The Floor",
  coachName: "AI Coach",
  disclaimerShort: "Not investment advice.",
  postFooter: "User post. Not investment advice.",
  aiFooter: "Educational feedback, not investment advice.",
  supportEmail: "support@example.com",
} as const;

export type Brand = typeof brand;

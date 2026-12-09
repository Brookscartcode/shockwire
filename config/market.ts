/** Exchange calendar settings for measuring reactions (BUILD_PROMPT 11.4). */
export const exchange = {
  timeZone: "America/New_York",
  /** Regular session, exchange local time. */
  open: "09:30",
  close: "16:00",
  earlyClose: "13:00",
  /** The benchmark every reaction is adjusted against. */
  benchmark: "SPY",
} as const;

/**
 * Early closes (13:00 ET). Full holidays need no list: a day without a daily bar from the provider is not
 * a session. Add dates here as the exchange publishes them.
 */
export const earlyCloses: readonly string[] = [
  "2024-07-03", "2024-11-29", "2024-12-24",
  "2025-07-03", "2025-11-28", "2025-12-24",
  "2026-11-27", "2026-12-24",
  "2027-11-26",
];

/** Trading-day offsets after the first session for each reaction window. */
export const reactionWindows = { first: 0, d1: 1, d5: 5, d20: 20 } as const;
export type ReactionWindowId = keyof typeof reactionWindows;

/** Elite beta-adjusted return: pre-event beta against SPY over this many trading days. */
export const betaLookbackDays = 120;
/** Need at least this many overlapping returns to report a beta. */
export const betaMinDays = 60;

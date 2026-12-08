/** Sign-in and session limits. */
export const auth = {
  sessionDays: 30,
  magicLinkMinutes: 15,
  cookieName: "sw-session",
  /** Per email address and per IP, over the window. */
  magicLinkLimit: { perEmail: 5, perIp: 20, windowMinutes: 15 },
  /** Writes to /api/me (saves, votes, watchlist edits) per user per minute. */
  actionsPerMinute: 60,
  minimumAge: 18,
} as const;

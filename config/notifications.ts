export const notificationDefaults = {
  maxPushPerDay: 3,
  briefingTime: "08:30",
  briefingTimeZone: "America/New_York",
  quietHours: { start: "22:00", end: "07:00" },
} as const;

/** Who gets told about what (BUILD_PROMPT 8, 11.3). */
export const notifyRules = {
  /** New events at or above this predicted severity notify everyone who wants high-impact alerts. */
  highImpactMin: 4,
  /** Kinds that may also go out as push (subject to caps and quiet hours). */
  pushKinds: ["high_impact", "watchlist_event", "story_update", "price_alert", "event_alert", "briefing", "reply", "ai_review"],
  /** Kinds that may also go out by email. */
  emailKinds: ["briefing", "billing"],
  /** In-app list length. */
  listLimit: 50,
} as const;

export const briefing = {
  events: 3,
  movers: 3,
  /** Events from the last N hours; falls back to the most recent if there are fewer. */
  lookbackHours: 24,
  /** Deliver within this many minutes after the user's chosen time. */
  deliveryWindowMinutes: 180,
} as const;

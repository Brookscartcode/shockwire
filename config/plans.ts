/** Plans and limits. Stripe is the source of truth for prices once Phase 4 lands (BUILD_PROMPT 9.1). */
export const plans = {
  free: {
    id: "free",
    name: "Free",
    monthly: 0,
    annual: 0,
    limits: {
      explainersPerDay: 3,
      aiReviewsPerMonth: 3,
      priceAlerts: 3,
      eventAlerts: 0,
      streakFreezesPerMonth: 0,
      moversRows: 10,
      databaseDays: 30,
    },
  },
  pro: {
    id: "pro",
    name: "Pro",
    monthly: 12.99,
    annual: 99,
    limits: {
      explainersPerDay: Infinity,
      aiReviewsPerMonth: 30,
      priceAlerts: 25,
      eventAlerts: 25,
      streakFreezesPerMonth: 2,
      moversRows: 100,
      databaseDays: Infinity,
    },
  },
  elite: {
    id: "elite",
    name: "Elite",
    monthly: 29.99,
    annual: 249,
    limits: {
      explainersPerDay: Infinity,
      aiReviewsPerMonth: 200,
      priceAlerts: 100,
      eventAlerts: 100,
      streakFreezesPerMonth: 5,
      moversRows: 100,
      databaseDays: Infinity,
    },
  },
} as const;

export type PlanId = keyof typeof plans;

export const launchOffers = {
  trialDays: 7,
  foundingMember: { plan: "pro" as const, annual: 69, seats: 500 },
  studentDiscountPct: 50,
};

/** Event database access for plans with a limited window: recent events plus a curated set of "Greatest hits". */
export const archiveAccess = {
  greatestHitsMinImpact: 4,
  pageSize: 30,
} as const;

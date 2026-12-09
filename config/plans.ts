/**
 * Plans and limits (BUILD_PROMPT 9.1). Stripe is the source of truth for what a customer pays; these
 * figures are for display and must match the prices `scripts/stripe-setup.ts` creates.
 */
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
      csvExport: false,
      adFree: false,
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
      csvExport: true,
      adFree: true,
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
      csvExport: true,
      adFree: true,
    },
  },
} as const;

export type PlanId = keyof typeof plans;

export type PaidPlanId = Exclude<PlanId, "free">;
export type BillingInterval = "month" | "year";

export const launchOffers = {
  /** Free trial on annual plans only. */
  trialDays: 7,
  /** "Founding member" Pro annual price for the first N annual subscribers, locked while subscribed. */
  foundingMember: { plan: "pro" as const, annual: 69, seats: 500 },
  studentDiscountPct: 50,
};

export const billing = {
  /** Paid features stay on this long after a failed payment while Stripe retries. */
  graceDays: 3,
  currency: "usd",
  /** Stripe price lookup keys, created by scripts/stripe-setup.ts. */
  lookupKeys: {
    pro_month: "shockwire_pro_monthly",
    pro_year: "shockwire_pro_annual",
    pro_founding: "shockwire_pro_founding_annual",
    elite_month: "shockwire_elite_monthly",
    elite_year: "shockwire_elite_annual",
  },
  /** CSV export: rows per file. */
  csvMaxRows: 5000,
} as const;

/** Referrals (BUILD_PROMPT 9.4): give a month of Pro, get a month of Pro once the friend pays. */
export const referrals = {
  /** Extra free days on the friend's first checkout. */
  refereeTrialDays: 30,
  rewardMonths: 1,
  cookie: "sw_ref",
  cookieDays: 30,
} as const;

/** Annual saving against twelve monthly payments, rounded down to a whole percent. */
export function annualSavingPct(id: PaidPlanId): number {
  const p = plans[id];
  return Math.floor((1 - p.annual / (p.monthly * 12)) * 100);
}

/** Event database access for plans with a limited window: recent events plus a curated set of "Greatest hits". */
export const archiveAccess = {
  greatestHitsMinImpact: 4,
  pageSize: 30,
} as const;

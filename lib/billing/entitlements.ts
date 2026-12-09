import { plans, type PlanId } from "@/config/plans";

/**
 * One entitlements module (BUILD_PROMPT 9.3). Pure, so the client can use it to decide what to show;
 * the server always re-checks with the plan from `public.effective_plan()` before doing anything.
 */
export type Feature = "csvExport" | "adFree" | "eventAlerts" | "fullArchive" | "unlimitedExplainers";
export type Limit = keyof (typeof plans)["free"]["limits"];

export function can(plan: PlanId, feature: Feature): boolean {
  const l = plans[plan].limits;
  switch (feature) {
    case "csvExport":
      return l.csvExport;
    case "adFree":
      return l.adFree;
    case "eventAlerts":
      return l.eventAlerts > 0;
    case "fullArchive":
      return l.databaseDays === Infinity;
    case "unlimitedExplainers":
      return l.explainersPerDay === Infinity;
  }
}

export function limit(plan: PlanId, key: Exclude<Limit, "csvExport" | "adFree">): number {
  return plans[plan].limits[key];
}

/** The paywall moments (BUILD_PROMPT 9.2): what the upgrade sheet says when one is hit. */
export const paywallReasons = {
  archive: "See the full archive, every event back to the start, with CSV export.",
  explainers: `You've opened ${plans.free.limits.explainersPerDay} explainers today. Pro explains every move, all day.`,
  aiReviews: `You've used your ${plans.free.limits.aiReviewsPerMonth} AI reviews this month. Pro gets ${plans.pro.limits.aiReviewsPerMonth}.`,
  priceAlerts: `The free plan has ${plans.free.limits.priceAlerts} price alerts. Pro has ${plans.pro.limits.priceAlerts}, with event alerts.`,
  eventAlerts: "Event alerts tell you when news touches a ticker. They come with Pro.",
  csvExport: "Export any search to CSV with Pro.",
  movers: `See the top ${plans.pro.limits.moversRows} movers with every view and filter.`,
} as const;
export type PaywallReason = keyof typeof paywallReasons;

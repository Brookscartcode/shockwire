import { launchOffers, plans, type BillingInterval, type PaidPlanId } from "@/config/plans";

export function priceLabel(id: PaidPlanId, interval: BillingInterval, founding: boolean): string {
  if (founding) return `$${launchOffers.foundingMember.annual}/yr`;
  return interval === "year" ? `$${plans[id].annual}/yr` : `$${plans[id].monthly}/mo`;
}

const f = plans.free.limits;
const p = plans.pro.limits;
const e = plans.elite.limits;

/** The plan comparison (BUILD_PROMPT 9.1), shared by the upgrade sheet and /pricing. */
export const planRows: { label: string; free: string; pro: string; elite: string }[] = [
  { label: "Impact feed, stories, hotspots", free: "Yes, with ads", pro: "Yes, no ads", elite: "Yes, no ads" },
  { label: "Quotes", free: "15-min delayed", pro: "Real-time where licensed", elite: "Real-time where licensed" },
  { label: "Event database", free: `Last ${f.databaseDays} days + Greatest hits`, pro: "Full archive + CSV export", elite: "Plus analog stats" },
  { label: "Movers", free: `Top ${f.moversRows}, basic filters`, pro: `Top ${p.moversRows}, every view`, elite: "Plus after similar drops" },
  { label: "Why it's moving", free: `${f.explainersPerDay} a day`, pro: "Unlimited", elite: "Unlimited" },
  { label: "AI Coach reviews", free: `${f.aiReviewsPerMonth} a month`, pro: `${p.aiReviewsPerMonth} a month`, elite: `${e.aiReviewsPerMonth} a month` },
  { label: "Alerts", free: `${f.priceAlerts} price alerts`, pro: `${p.priceAlerts}, with event alerts`, elite: `${e.priceAlerts}, with portfolio alerts` },
  { label: "Portfolio Exposure Map", free: "–", pro: "–", elite: "Yes" },
  { label: "Weekly AI trading debrief", free: "–", pro: "–", elite: "Yes" },
  { label: "Streak freezes", free: "–", pro: `${p.streakFreezesPerMonth} a month`, elite: `${e.streakFreezesPerMonth} a month` },
  { label: "Post, comment, react, predict", free: "Yes", pro: "Yes", elite: "Yes" },
];

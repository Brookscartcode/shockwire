import { addDays } from "@/lib/market/calendar";

/**
 * Streaks (BUILD_PROMPT 8). A day counts when the user reads the briefing or votes on a prediction. The
 * streak is alive if today or yesterday counts. Paid plans may cover missed days with freezes: each
 * calendar month allows `freezesPerMonth` covered days. Pure; the nightly job stores the result.
 */
export function computeStreak(activeDays: Iterable<string>, today: string, freezesPerMonth: number): { streak: number; freezesUsedThisMonth: number } {
  const days = new Set(activeDays);
  let cursor = days.has(today) ? today : addDays(today, -1);
  if (!days.has(cursor)) return { streak: 0, freezesUsedThisMonth: 0 };
  const usedByMonth = new Map<string, number>();
  let streak = 0;
  while (true) {
    if (days.has(cursor)) {
      streak++;
      cursor = addDays(cursor, -1);
      continue;
    }
    // A missed day: use a freeze if the month has one left and the streak continues before the gap.
    const month = cursor.slice(0, 7);
    const used = usedByMonth.get(month) ?? 0;
    if (used < freezesPerMonth && days.has(addDays(cursor, -1))) {
      usedByMonth.set(month, used + 1);
      cursor = addDays(cursor, -1);
      continue;
    }
    break;
  }
  return { streak, freezesUsedThisMonth: usedByMonth.get(today.slice(0, 7)) ?? 0 };
}

/** Prediction resolution: "Will X close higher on <date> than <reference>?" */
export function resolveHigher(refClose: number, resolveClose: number): "yes" | "no" {
  return resolveClose > refClose ? "yes" : "no";
}

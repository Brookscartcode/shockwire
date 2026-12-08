const DAY = 86_400_000;

/** Quantize the demo clock so cached snapshots agree within a minute. */
export function demoNow(nowMs: number): number {
  return Math.floor(nowMs / 60_000) * 60_000;
}

/** UTC midnight for the given time. */
export function utcDay(ms: number): number {
  return Math.floor(ms / DAY) * DAY;
}

/** The date `n` weekdays before `ms` (n = 0 returns the most recent weekday at or before `ms`). */
export function businessDaysAgo(ms: number, n: number): number {
  let d = utcDay(ms);
  const isWeekend = (t: number) => {
    const wd = new Date(t).getUTCDay();
    return wd === 0 || wd === 6;
  };
  while (isWeekend(d)) d -= DAY;
  let left = n;
  while (left > 0) {
    d -= DAY;
    if (!isWeekend(d)) left--;
  }
  return d;
}

/** Whole weekdays between two times (a ≥ b). */
export function businessDaysBetween(a: number, b: number): number {
  let count = 0;
  let d = utcDay(b);
  const end = utcDay(a);
  while (d < end) {
    d += DAY;
    const wd = new Date(d).getUTCDay();
    if (wd !== 0 && wd !== 6) count++;
  }
  return count;
}

export const MS = { minute: 60_000, hour: 3_600_000, day: DAY } as const;

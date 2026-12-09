import { earlyCloses, exchange } from "@/config/market";
import type { DailyBar } from "@/lib/providers/types";

/**
 * Exchange-calendar helpers (BUILD_PROMPT 11.4). Sessions are the days the provider has a daily bar for,
 * so holidays and unscheduled closures (such as September 2001) need no list. Times are converted with
 * the IANA zone, so daylight saving is handled.
 */

const formatters = new Map<string, Intl.DateTimeFormat>();
function fmtFor(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
    formatters.set(timeZone, f);
  }
  return f;
}

export function zoneParts(ms: number, timeZone: string = exchange.timeZone) {
  const fmt = fmtFor(timeZone);
  const p = Object.fromEntries(fmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { y: Number(p.year), m: Number(p.month), d: Number(p.day), hh: Number(p.hour), mm: Number(p.minute), ss: Number(p.second) };
}

/** The local date (YYYY-MM-DD) at an instant, on the exchange clock by default. */
export function exchangeDate(ms: number, timeZone: string = exchange.timeZone): string {
  const p = zoneParts(ms, timeZone);
  return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}

/** Offset of a time zone from UTC at an instant, in minutes (e.g. −240 for EDT). */
export function zoneOffsetMinutes(ms: number, timeZone: string = exchange.timeZone): number {
  const p = zoneParts(ms, timeZone);
  const asUtc = Date.UTC(p.y, p.m - 1, p.d, p.hh, p.mm, p.ss);
  return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / 60_000);
}

/** UTC instant of a wall-clock time on a date in a time zone. */
export function zonedTime(date: string, hhmm: string, timeZone: string = exchange.timeZone): number {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = hhmm.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  // Two passes settle the offset across a DST boundary.
  let t = guess - zoneOffsetMinutes(guess, timeZone) * 60_000;
  t = guess - zoneOffsetMinutes(t, timeZone) * 60_000;
  return t;
}

export function sessionOpen(date: string): number {
  return zonedTime(date, exchange.open);
}

export function sessionClose(date: string): number {
  return zonedTime(date, earlyCloses.includes(date) ? exchange.earlyClose : exchange.close);
}

/** Add days to a YYYY-MM-DD date. */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export interface EventSessions {
  /** Index of the baseline bar: the last regular-session close before the event. */
  baseIndex: number;
  /** Index of the first session whose close comes after the event. */
  firstIndex: number;
  /** True when the event happened while that first session was open. */
  duringSession: boolean;
}

/**
 * Locate an event on a bar series. Bars must be sorted oldest first. Returns null when the bars don't
 * cover a close before the event or a session after it.
 */
export function locateEvent(bars: DailyBar[], eventMs: number): EventSessions | null {
  let firstIndex = -1;
  for (let i = 0; i < bars.length; i++) {
    if (sessionClose(bars[i].date) > eventMs) {
      firstIndex = i;
      break;
    }
  }
  if (firstIndex <= 0) return null;
  const date = bars[firstIndex].date;
  const duringSession = eventMs >= sessionOpen(date) && eventMs < sessionClose(date);
  return { baseIndex: firstIndex - 1, firstIndex, duringSession };
}

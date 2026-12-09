import { zoneParts } from "@/lib/market/calendar";

/**
 * Delivery rules (BUILD_PROMPT 8): at most N pushes a day, nothing in quiet hours, and the Daily Briefing
 * at each user's chosen local time. Pure, so it's unit-tested.
 */

export interface DeliveryPrefs {
  timezone: string;
  quietStart: string | null;
  quietEnd: string | null;
  dailyPushCap: number;
  pushEnabled: boolean;
}

function minutesOf(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + (m || 0);
}

export function localMinutes(nowMs: number, timeZone: string): number {
  const p = zoneParts(nowMs, safeZone(timeZone));
  return p.hh * 60 + p.mm;
}

export function localDate(nowMs: number, timeZone: string): string {
  const p = zoneParts(nowMs, safeZone(timeZone));
  return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}

/** Falls back to the default zone when a stored zone name is invalid. */
export function safeZone(timeZone: string): string {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return timeZone;
  } catch {
    return "America/New_York";
  }
}

/** Quiet hours can wrap midnight (22:00 to 07:00). */
export function inQuietHours(nowMs: number, p: Pick<DeliveryPrefs, "timezone" | "quietStart" | "quietEnd">): boolean {
  if (!p.quietStart || !p.quietEnd) return false;
  const now = localMinutes(nowMs, p.timezone);
  const start = minutesOf(p.quietStart);
  const end = minutesOf(p.quietEnd);
  if (start === end) return false;
  return start < end ? now >= start && now < end : now >= start || now < end;
}

export function canPush(nowMs: number, p: DeliveryPrefs, pushesToday: number): { ok: boolean; reason?: "disabled" | "cap" | "quiet" } {
  if (!p.pushEnabled || p.dailyPushCap <= 0) return { ok: false, reason: "disabled" };
  if (pushesToday >= p.dailyPushCap) return { ok: false, reason: "cap" };
  if (inQuietHours(nowMs, p)) return { ok: false, reason: "quiet" };
  return { ok: true };
}

/** The user's local date if their briefing is due now (their time has passed, within the window). */
export function briefingDue(nowMs: number, timeZone: string, briefingTime: string, windowMinutes: number): string | null {
  const now = localMinutes(nowMs, timeZone);
  const at = minutesOf(briefingTime);
  return now >= at && now < at + windowMinutes ? localDate(nowMs, timeZone) : null;
}

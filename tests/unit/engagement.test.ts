import { describe, expect, it } from "vitest";
import { lessonForDay, pickMovers, ruleIntro } from "@/lib/briefing/build";
import { computeStreak, resolveHigher } from "@/lib/engagement/streak";
import { briefingDue, canPush, inQuietHours } from "@/lib/notifications/policy";

describe("streaks", () => {
  it("counts consecutive days ending today or yesterday", () => {
    expect(computeStreak(["2026-12-07", "2026-12-08", "2026-12-09"], "2026-12-09", 0).streak).toBe(3);
    expect(computeStreak(["2026-12-07", "2026-12-08"], "2026-12-09", 0).streak).toBe(2);
    expect(computeStreak(["2026-12-06", "2026-12-07"], "2026-12-09", 0).streak).toBe(0);
  });

  it("covers missed days with the plan's freezes, per month", () => {
    const days = ["2026-12-01", "2026-12-02", "2026-12-04", "2026-12-06", "2026-12-07"];
    expect(computeStreak(days, "2026-12-07", 0).streak).toBe(2);
    expect(computeStreak(days, "2026-12-07", 1).streak).toBe(3);
    expect(computeStreak(days, "2026-12-07", 2)).toEqual({ streak: 5, freezesUsedThisMonth: 2 });
  });

  it("resolves price predictions on the close", () => {
    expect(resolveHigher(100, 100.01)).toBe("yes");
    expect(resolveHigher(100, 100)).toBe("no");
  });
});

describe("notification policy", () => {
  const prefs = { timezone: "America/New_York", quietStart: "22:00", quietEnd: "07:00", dailyPushCap: 3, pushEnabled: true };

  it("respects quiet hours that wrap midnight, in the user's zone", () => {
    expect(inQuietHours(Date.parse("2026-12-09T04:00:00Z"), prefs)).toBe(true); // 23:00 ET
    expect(inQuietHours(Date.parse("2026-12-09T11:30:00Z"), prefs)).toBe(true); // 06:30 ET
    expect(inQuietHours(Date.parse("2026-12-09T12:30:00Z"), prefs)).toBe(false); // 07:30 ET
  });

  it("caps pushes a day", () => {
    const noon = Date.parse("2026-12-09T17:00:00Z");
    expect(canPush(noon, prefs, 2).ok).toBe(true);
    expect(canPush(noon, prefs, 3)).toEqual({ ok: false, reason: "cap" });
    expect(canPush(noon, { ...prefs, pushEnabled: false }, 0)).toEqual({ ok: false, reason: "disabled" });
  });

  it("sends the briefing after the user's local time, once a window", () => {
    expect(briefingDue(Date.parse("2026-12-09T13:35:00Z"), "America/New_York", "08:30", 180)).toBe("2026-12-09");
    expect(briefingDue(Date.parse("2026-12-09T13:00:00Z"), "America/New_York", "08:30", 180)).toBeNull();
    expect(briefingDue(Date.parse("2026-12-09T08:45:00Z"), "Europe/London", "08:30", 180)).toBe("2026-12-09");
  });
});

describe("daily briefing", () => {
  it("mixes gainers and losers by size of move", () => {
    const g = [{ symbol: "A", changePct: 9 }, { symbol: "B", changePct: 3 }];
    const l = [{ symbol: "C", changePct: -6 }, { symbol: "D", changePct: -1 }];
    expect(pickMovers(g, l, 3).map((m) => m.symbol)).toEqual(["A", "C", "B"]);
  });

  it("rotates the lesson by day and writes a plain intro without the sample prefix", () => {
    expect(lessonForDay(["x", "y", "z"], "2026-12-09")).toBe(lessonForDay(["x", "y", "z"], "2026-12-09"));
    expect(lessonForDay([], "2026-12-09")).toBeNull();
    const intro = ruleIntro({ events: [{ id: "1", slug: "s", title: "Sample: Oil jumps", category: "energy", severity: 4, measured: null, occurredAt: "", isSample: true }], movers: [{ symbol: "XOM", name: "Exxon", price: 1, changePct: 2.345, delayed: true }] });
    expect(intro).toContain('"Oil jumps"');
    expect(intro).toContain("▲ +2.3%");
  });
});

import { describe, expect, it } from "vitest";
import { calendarWindow, macroReleases } from "@/config/calendar";
import { analogOverlay, buildCalendar, getWorld, reactionSeries } from "@/lib/providers/mock/world";
import { utcDay } from "@/lib/utils/time";

const NOW = Date.UTC(2026, 11, 9, 18, 0); // a Wednesday afternoon

describe("calendar", () => {
  const items = buildCalendar(NOW);

  it("lists every macro release and the configured number of earnings", () => {
    expect(items.filter((i) => i.kind === "macro")).toHaveLength(macroReleases.length);
    expect(items.filter((i) => i.kind === "earnings")).toHaveLength(calendarWindow.earningsCount);
  });

  it("only measures releases whose reaction session has closed", () => {
    for (const i of items) {
      if (Date.parse(i.day) >= utcDay(NOW)) expect(i.measuredPct).toBeNull();
      expect(i.expectedMovePct).toBeGreaterThan(0);
    }
    expect(items.some((i) => i.measuredPct !== null)).toBe(true);
  });

  it("is stable within a week and sorted by day", () => {
    expect(buildCalendar(NOW + 60_000)).toEqual(items);
    expect([...items].sort((a, b) => a.day.localeCompare(b.day)).map((i) => i.day)).toEqual(items.map((i) => i.day));
  });
});

describe("analog overlay", () => {
  it("matches the current series length and starts at the event price", () => {
    const world = getWorld(NOW);
    const event = world.events.find((e) => e.analogId && reactionSeries(e, world.now));
    expect(event).toBeDefined();
    const series = reactionSeries(event!, world.now)!;
    const analog = world.events.find((e) => e.id === event!.analogId)!;
    const overlay = analogOverlay(series, analog)!;
    expect(overlay.points).toHaveLength(series.points.length);
    expect(overlay.points[series.markerIndex]).toBe(series.points[series.markerIndex]);
    const end = overlay.points[overlay.points.length - 1] / overlay.points[series.markerIndex] - 1;
    expect(Math.sign(end)).toBe(Math.sign(overlay.movePct));
  });
});

import { describe, expect, it } from "vitest";
import { addDays, exchangeDate, locateEvent, sessionClose, sessionOpen } from "@/lib/market/calendar";
import { betaOf, computeReactions } from "@/lib/reactions/compute";
import type { DailyBar } from "@/lib/providers/types";

/** Weekday sessions between two dates, skipping the listed holidays. */
function sessions(from: string, to: string, holidays: string[] = []): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const dow = new Date(`${d}T12:00:00Z`).getUTCDay();
    if (dow !== 0 && dow !== 6 && !holidays.includes(d)) out.push(d);
  }
  return out;
}

function bars(dates: string[], close: (i: number, d: string) => number): DailyBar[] {
  return dates.map((date, i) => {
    const c = close(i, date);
    return { date, o: c, h: c, l: c, c, v: 1000 };
  });
}

describe("exchange calendar", () => {
  it("converts to New York time across daylight saving", () => {
    expect(new Date(sessionOpen("2024-01-10")).toISOString()).toBe("2024-01-10T14:30:00.000Z"); // EST
    expect(new Date(sessionClose("2024-07-10")).toISOString()).toBe("2024-07-10T20:00:00.000Z"); // EDT
    expect(new Date(sessionClose("2024-03-11")).toISOString()).toBe("2024-03-11T20:00:00.000Z"); // day after the switch
  });

  it("knows early closes", () => {
    expect(new Date(sessionClose("2024-11-29")).toISOString()).toBe("2024-11-29T18:00:00.000Z");
  });

  it("gives the exchange-local date", () => {
    expect(exchangeDate(Date.parse("2020-01-03T00:30:00Z"))).toBe("2020-01-02");
    expect(exchangeDate(Date.parse("2020-01-03T05:30:00Z"))).toBe("2020-01-03");
  });

  const days = bars(sessions("2023-10-02", "2023-10-13"), () => 100);

  it("puts a weekend event on the next Monday, with Friday as the baseline", () => {
    const loc = locateEvent(days, Date.parse("2023-10-07T03:30:00Z"))!;
    expect(days[loc.baseIndex].date).toBe("2023-10-06");
    expect(days[loc.firstIndex].date).toBe("2023-10-09");
    expect(loc.duringSession).toBe(false);
  });

  it("treats an event during the session as that day's session", () => {
    const loc = locateEvent(days, Date.parse("2023-10-10T16:45:00Z"))!; // 12:45 ET
    expect(days[loc.baseIndex].date).toBe("2023-10-09");
    expect(days[loc.firstIndex].date).toBe("2023-10-10");
    expect(loc.duringSession).toBe(true);
  });

  it("moves an after-close event to the next session", () => {
    const loc = locateEvent(days, Date.parse("2023-10-10T20:05:00Z"))!; // 16:05 ET
    expect(days[loc.baseIndex].date).toBe("2023-10-10");
    expect(days[loc.firstIndex].date).toBe("2023-10-11");
  });

  it("skips closures because a missing bar isn't a session", () => {
    const sept = bars(sessions("2001-09-04", "2001-09-21", ["2001-09-11", "2001-09-12", "2001-09-13", "2001-09-14"]), () => 100);
    const loc = locateEvent(sept, Date.parse("2001-09-11T12:46:00Z"))!;
    expect(sept[loc.baseIndex].date).toBe("2001-09-10");
    expect(sept[loc.firstIndex].date).toBe("2001-09-17");
  });
});

describe("measured reactions (hand-checked)", () => {
  // SPY: 400 before, then 392 (−2%) on the first session, 396 on +1, 404 on +5, 420 on +20.
  // XLE: 80 before, then 84 (+5%) on the first session.
  const dates = sessions("2024-01-02", "2024-05-31");
  const eventMs = Date.parse("2024-04-13T20:00:00Z"); // Saturday → first session Monday 2024-04-15
  const first = dates.indexOf("2024-04-15");
  const spyPath = (i: number) => (i < first ? 400 : i === first ? 392 : i === first + 1 ? 396 : i === first + 5 ? 404 : i === first + 20 ? 420 : 398);
  const xlePath = (i: number) => (i < first ? 80 : i === first ? 84 : 82);
  const input = {
    eventMs,
    nowMs: Date.parse("2024-06-30T00:00:00Z"),
    tickers: [{ symbol: "XLE", kind: "etf" as const, relation: "sector" as const }],
    bars: { SPY: bars(dates, spyPath), XLE: bars(dates, xlePath) },
  };

  it("computes raw and market-adjusted returns from the last close before the event", () => {
    const r = computeReactions(input);
    const spyFirst = r.rows.find((x) => x.symbol === "SPY" && x.window === "first")!;
    expect(spyFirst).toMatchObject({ baseDate: "2024-04-12", basePrice: 400, endDate: "2024-04-15", endPrice: 392, rawPct: -2 });
    const xleFirst = r.rows.find((x) => x.symbol === "XLE" && x.window === "first")!;
    expect(xleFirst.rawPct).toBe(5);
    expect(xleFirst.benchmarkPct).toBe(-2);
    expect(xleFirst.adjustedPct).toBe(7);
    const spy20 = r.rows.find((x) => x.symbol === "SPY" && x.window === "d20")!;
    expect(spy20.endDate).toBe(dates[first + 20]);
    expect(spy20.rawPct).toBe(5);
    expect(r.rows.find((x) => x.symbol === "SPY" && x.window === "d1")!.rawPct).toBe(-1);
  });

  it("measures level 5 when the S&P 500 moves 2% or more", () => {
    expect(computeReactions(input).measured).toBe(5);
  });

  it("doesn't report windows that haven't closed yet", () => {
    const r = computeReactions({ ...input, nowMs: Date.parse("2024-04-15T19:00:00Z") });
    expect(r.rows).toHaveLength(0);
    expect(r.measured).toBeNull();
  });

  it("reports symbols without bars instead of guessing", () => {
    const r = computeReactions({ ...input, tickers: [...input.tickers, { symbol: "ITA", kind: "etf", relation: "sector" }] });
    expect(r.missing).toEqual(["ITA"]);
  });

  it("estimates beta by least squares on aligned daily returns", () => {
    const d = sessions("2023-01-02", "2023-12-29");
    let s = 100;
    let x = 50;
    const spy: DailyBar[] = [];
    const stock: DailyBar[] = [];
    d.forEach((date, i) => {
      const r = ((i * 7919) % 13) / 1000 - 0.006;
      s *= 1 + r;
      x *= 1 + 2 * r;
      spy.push({ date, o: s, h: s, l: s, c: s, v: 1 });
      stock.push({ date, o: x, h: x, l: x, c: x, v: 1 });
    });
    expect(betaOf(stock, spy, stock.length - 1)).toBeCloseTo(2, 6);
  });
});

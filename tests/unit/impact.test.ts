import { describe, expect, it } from "vitest";
import { measureImpact } from "@/lib/impact";

const stock = (movePct: number) => ({ symbol: "XOM", kind: "stock" as const, relation: "direct" as const, movePct });

describe("measureImpact", () => {
  it("is 5 when the S&P 500 moves 2% or more", () => {
    expect(measureImpact([stock(0.1)], -2.1)).toBe(5);
  });
  it("is 4 for a commodity proxy moving 4% raw", () => {
    expect(measureImpact([{ symbol: "USO", kind: "commodity", relation: "direct", movePct: 4.2 }], 0.3)).toBe(4);
  });
  it("is 4 for a sector ETF moving 2% market-adjusted", () => {
    expect(measureImpact([{ symbol: "XLE", kind: "etf", relation: "sector", movePct: 2.6 }], 0.4)).toBe(4);
  });
  it("uses market-adjusted moves for single stocks", () => {
    expect(measureImpact([stock(3.5)], 0.2)).toBe(3);
    // A 3% move on a day the market rose 1.8% is only 1.2% adjusted.
    expect(measureImpact([stock(3)], 1.8)).toBe(1);
    expect(measureImpact([stock(-1.7)], 0)).toBe(2);
  });
  it("ignores SPY itself as a linked ticker", () => {
    expect(measureImpact([{ symbol: "SPY", kind: "etf", relation: "direct", movePct: 1.9 }], 1.9)).toBe(1);
  });
});

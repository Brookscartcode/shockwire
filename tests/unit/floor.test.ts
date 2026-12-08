import { describe, expect, it } from "vitest";
import { newAccount } from "@/config/social";
import { floorLimits } from "@/config/social";
import { screen, stricter, hasLink, type ModerationContext } from "@/lib/moderation/heuristics";
import { cannedCoachReview } from "@/lib/ai/coach-input";
import { coachOutputSchema, coachReviewSchema, fromCoachReview, toCoachReview } from "@/lib/ai/schemas";
import { coachInputFor, getWorld } from "@/lib/providers/mock/world";
import { leaderboardFromClosed, leaderboardScore } from "@/lib/social/stats";
import { outsideRange, tradePnl } from "@/lib/social/trade";
import { createPostSchema, floorActionSchema } from "@/lib/floor/schema";

const NOW = Date.UTC(2026, 11, 8, 15, 30);

const ctx = (over: Partial<ModerationContext> = {}): ModerationContext => ({
  tickerMarketCap: 4e8,
  accountAgeDays: 1,
  level: 1,
  recentTexts: [],
  newAccountDays: floorLimits.newAccountDays,
  ...over,
});

describe("moderation heuristics", () => {
  it("blocks a pump-and-dump post on a small cap", () => {
    const d = screen("DHT to the moon 🚀🚀 load up now before it rips, easy money, guaranteed 10x", ctx());
    expect(d.action).toBe("block");
    expect(d.reasons).toContain("pump_promotion");
  });

  it("blocks signal selling", () => {
    const d = screen("DM me for signals, join my telegram group, 90% win rate", ctx({ tickerMarketCap: null }));
    expect(d.action).toBe("block");
    expect(d.reasons).toContain("signal_selling");
  });

  it("allows an ordinary trade write-up", () => {
    const d = screen("Bought a starter in XLE after the terminal strike, stop under last week's low.", ctx({ tickerMarketCap: 9e10, accountAgeDays: 400 }));
    expect(d.action).toBe("allow");
  });

  it("flags repeated text", () => {
    const text = "Same long announcement copied everywhere across the floor today";
    expect(screen(text, ctx({ recentTexts: [text], tickerMarketCap: null })).score).toBeGreaterThan(0);
  });

  it("flags contact details but not prices or volumes", () => {
    const quiet = ctx({ tickerMarketCap: null, accountAgeDays: 400 });
    expect(screen("Call me at 415-555-0123", quiet).reasons).toContain("personal_info");
    expect(screen("Text +44 7700 900123 for more", quiet).reasons).toContain("personal_info");
    expect(screen("write me at trader@example.com", quiet).reasons).toContain("personal_info");
    expect(screen("Volume hit 1796766062681 shares, then 12,500,000 more at 92.91", quiet).action).toBe("allow");
  });

  it("detects links", () => {
    expect(hasLink("see https://example.com")).toBe(true);
    expect(hasLink("no link here, just 4.5%")).toBe(false);
    expect(newAccount.linkBlockDays).toBeGreaterThan(0);
  });

  it("keeps the stricter decision", () => {
    const allow = screen("fine", ctx({ tickerMarketCap: null, accountAgeDays: 400 }));
    const block = { ...allow, action: "block" as const, reasons: ["spam" as const], source: "ai" as const };
    expect(stricter(allow, block).action).toBe("block");
    expect(stricter(block, allow).action).toBe("block");
  });
});

describe("AI Coach without a key", () => {
  it("returns a schema-valid canned review for every seeded trade", () => {
    const w = getWorld(NOW);
    let n = 0;
    for (const p of w.posts) {
      const input = coachInputFor(w, p);
      if (!input) continue;
      const review = cannedCoachReview(input);
      expect(coachReviewSchema.safeParse(review).success).toBe(true);
      expect(coachOutputSchema.safeParse(fromCoachReview(review)).success).toBe(true);
      expect(toCoachReview(fromCoachReview(review))).toEqual(review);
      n++;
    }
    expect(n).toBeGreaterThan(10);
  });
});

describe("rule-based coach", () => {
  it("reads 'no stop' as no exit plan", () => {
    const w = getWorld(NOW);
    const input = w.posts.map((p) => coachInputFor(w, p)).find((x) => x !== null)!;
    const without = cannedCoachReview({ ...input, thesis: "Chased the spike, no stop yet.", outcome: null });
    expect(without.tags).toContain("no_stop");
    const withStop = cannedCoachReview({ ...input, thesis: "Stop under last week's low.", outcome: null });
    expect(withStop.tags).toContain("good_stop");
  });
});

describe("trade tickets", () => {
  it("computes P/L from prices", () => {
    expect(tradePnl("long", "shares", 100, 110)).toBe(10);
    expect(tradePnl("short", "shares", 100, 110)).toBe(-10);
    expect(tradePnl("long", "option", 100, 105)).toBe(40);
    expect(tradePnl("long", "option", 100, 50)).toBe(-100);
  });

  it("flags prices outside the day's range", () => {
    expect(outsideRange(120, { h: 110, l: 100 })).toBe(true);
    expect(outsideRange(95, { h: 110, l: 100 })).toBe(true);
    expect(outsideRange(105, { h: 110, l: 100 })).toBe(false);
  });

  it("validates the composer's input", () => {
    const ok = createPostSchema.safeParse({
      type: "trade",
      symbol: "XLE",
      direction: "long",
      instrument: "shares",
      option: null,
      entryDate: "2026-12-01",
      entryPrice: 90,
      exitDate: null,
      exitPrice: null,
      sizePct: 4,
      emotion: "conviction",
      thesis: "Supply shock.",
      outcome: "",
    });
    expect(ok.success).toBe(true);
    expect(floorActionSchema.safeParse({ type: "react", postId: "p-01", kind: "not-a-reaction" }).success).toBe(false);
  });
});

describe("leaderboard", () => {
  it("penalises the largest loss", () => {
    expect(leaderboardScore([10, 10, 10, 10, -20])).toEqual({ avgReturn: 4, worstLoss: -20, score: -6 });
  });

  it("needs the minimum closed trades inside the window", () => {
    const users = getWorld(NOW).users.slice(0, 2);
    const day = (d: number) => new Date(NOW - d * 86_400_000).toISOString();
    const closed = [
      ...[1, 2, 3, 4, 5].map((d) => ({ authorId: users[0].id, exitDate: day(d), pnlPct: 2 })),
      ...[1, 2, 3, 4].map((d) => ({ authorId: users[1].id, exitDate: day(d), pnlPct: 50 })),
      { authorId: users[1].id, exitDate: day(20), pnlPct: 50 },
    ];
    const weekly = leaderboardFromClosed(closed, users, NOW, "weekly");
    expect(weekly.map((r) => r.user.id)).toEqual([users[0].id]);
    expect(leaderboardFromClosed(closed, users, NOW, "monthly")[0].user.id).toBe(users[1].id);
  });
});

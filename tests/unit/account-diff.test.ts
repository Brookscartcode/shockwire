import { describe, expect, it } from "vitest";
import { diffState } from "@/lib/account/diff";
import { actionSchema } from "@/lib/account/schema";

const base = { watchlist: ["NVDA", "XLE"], savedEvents: ["ev-001"], followedStories: [], votes: {}, reactions: {} };

describe("diffState", () => {
  it("returns nothing when nothing changed", () => {
    expect(diffState(base, { ...base })).toEqual([]);
  });

  it("turns list edits into add and remove actions", () => {
    const actions = diffState(base, { ...base, watchlist: ["NVDA", "TSM"], savedEvents: [], followedStories: ["st-gulf"] });
    expect(actions).toEqual([
      { type: "watchlist", symbol: "TSM", op: "add" },
      { type: "watchlist", symbol: "XLE", op: "remove" },
      { type: "save", eventId: "ev-001", op: "remove" },
      { type: "followStory", storyId: "st-gulf", op: "add" },
    ]);
  });

  it("splits prediction votes from bull/bear sentiment", () => {
    const actions = diffState(base, { ...base, votes: { "pr-ev-001": "yes", "bb:NVDA": "no" } });
    expect(actions).toContainEqual({ type: "vote", predictionId: "pr-ev-001", vote: "yes" });
    expect(actions).toContainEqual({ type: "sentiment", symbol: "NVDA", vote: "bear" });
  });

  it("never sends a changed prediction vote: votes are final", () => {
    expect(diffState({ ...base, votes: { p1: "yes" } }, { ...base, votes: { p1: "no" } })).toEqual([]);
  });

  it("produces actions the server schema accepts", () => {
    const actions = diffState(base, { ...base, watchlist: ["NVDA", "XLE", "brk.b"], reactions: { "ev-002": "fire" } });
    for (const a of actions) expect(actionSchema.safeParse(a).success).toBe(true);
  });
});

describe("actionSchema", () => {
  it("rejects bad handles, symbols and under-18 onboarding", () => {
    expect(actionSchema.safeParse({ type: "profile", handle: "No Spaces!" }).success).toBe(false);
    expect(actionSchema.safeParse({ type: "watchlist", symbol: "DROP TABLE", op: "add" }).success).toBe(false);
    const onboarding = { type: "onboarding", handle: "tape_reader", interests: [], regions: [], watchlist: ["NVDA", "XLE", "GLD"], prefs: { highImpact: true, watchlistEvents: true, dailyBriefing: false } };
    expect(actionSchema.safeParse({ ...onboarding, adultConfirmed: false }).success).toBe(false);
    expect(actionSchema.safeParse({ ...onboarding, adultConfirmed: true }).success).toBe(true);
  });

  it("requires at least three onboarding tickers", () => {
    const r = actionSchema.safeParse({ type: "onboarding", handle: "abc", adultConfirmed: true, interests: [], regions: [], watchlist: ["NVDA"], prefs: { highImpact: true, watchlistEvents: true, dailyBriefing: true } });
    expect(r.success).toBe(false);
  });
});

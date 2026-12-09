import { describe, expect, it } from "vitest";
import type { Classification } from "@/lib/ai/schemas";
import { clusterArticles, jaccard, pickStory, proposeStories, titleTokens, type CandidateEvent } from "@/lib/ingest/cluster";
import { ruleClassify } from "@/lib/ingest/rules";
import type { ClassifiedArticle, IngestArticle, KnownTickers } from "@/lib/ingest/types";
import { isEventWorthy, sanitizeClassification } from "@/lib/ingest/validate";
import { statusFor } from "@/lib/ingest/pipeline";
import { wireArticles, wireScenarios } from "@/lib/providers/mock/wire";
import { seedTickers, tickerBySymbol } from "@/lib/providers/mock/tickers";
import { fromMarketaux, marketauxTime } from "@/lib/providers/marketaux/news";
import { aggDate } from "@/lib/providers/massive/market";

const known: KnownTickers = new Map(seedTickers.map((t) => [t.symbol, { symbol: t.symbol, kind: t.kind, sector: t.sector }]));

function article(id: string, title: string, tickers: string[], at: string, source = "Northgate Wire"): IngestArticle {
  return { id, sourceId: source.toLowerCase().replace(/ /g, "-"), sourceName: source, sourceTier: 1, url: null, title, snippet: "", publishedAt: at, providerTickers: tickers, entities: [], isSample: true };
}

function classified(a: IngestArticle, over: Partial<Classification> = {}): ClassifiedArticle {
  return { ...a, c: { ...ruleClassify(a, known), ...over }, model: "rules", promptVersion: "rules-v1" };
}

describe("classification guardrails", () => {
  it("drops tickers that aren't in our tickers table", () => {
    const c = ruleClassify(article("a", "Oil jumps", ["USO"], "2026-12-09T12:00:00Z"), known);
    const s = sanitizeClassification({ ...c, tickers: [...c.tickers, { symbol: "ZZZZ", relation: "direct", confidence: 0.9 }, { symbol: "xle", relation: "sector", confidence: 0.8 }] }, known);
    expect(s.tickers.map((t) => t.symbol).sort()).toEqual(["USO", "XLE"]);
  });

  it("drops low-confidence and duplicate tickers and clamps severity", () => {
    const c = ruleClassify(article("a", "Oil jumps", ["USO"], "2026-12-09T12:00:00Z"), known);
    const s = sanitizeClassification({ ...c, severity: 9, tickers: [{ symbol: "USO", relation: "commodity_proxy", confidence: 0.9 }, { symbol: "USO", relation: "direct", confidence: 0.7 }, { symbol: "XLE", relation: "sector", confidence: 0.2 }] }, known);
    expect(s.tickers).toHaveLength(1);
    expect(s.severity).toBe(5);
  });

  it("rule classifier picks a category, keeps known tags and never invents tickers", () => {
    const c = ruleClassify(article("a", "Sample: Refiners shut units ahead of hurricane landfall", ["XLE", "VLO", "NOPE"], "2026-12-09T12:00:00Z"), known);
    expect(["disasters", "energy"]).toContain(c.category);
    expect(c.tickers.map((t) => t.symbol)).toEqual(["XLE", "VLO"]);
    expect(isEventWorthy(c)).toBe(true);
  });
});

describe("clustering", () => {
  const t0 = "2026-12-09T12:00:00Z";
  const t1 = "2026-12-09T12:20:00Z";

  it("joins reports of one event, even when keywords disagree", () => {
    const a = classified(article("a", "Sample: Tanker diverted after drone sighting near Gulf shipping lane", ["USO", "XLE"], t0));
    const b = classified(article("b", "Sample: Crude futures climb as Gulf tanker traffic slows", ["USO", "XLE"], t1, "Harbor Ledger"));
    const r = clusterArticles([b, a], []);
    expect(r.created.size).toBe(1);
    expect(r.assignments.get("a")).toBe(r.assignments.get("b"));
  });

  it("keeps different events apart", () => {
    const a = classified(article("a", "Chipmakers slide on export rules", ["NVDA", "SMH"], t0));
    const b = classified(article("b", "Regional banks drop on deposit report", ["KRE", "XLF"], t1));
    expect(clusterArticles([a, b], []).created.size).toBe(2);
  });

  it("joins an existing event inside the window, not outside it", () => {
    const ev: CandidateEvent = { id: "ev1", clusterKey: "tickers-nvda-smh", category: "tech", region: "north_america", tickers: ["NVDA", "SMH"], title: "Chipmakers slide", occurredAt: t0, storyId: null };
    const near = classified(article("n", "Chip export rules widen", ["NVDA", "SMH"], t1));
    const far = classified(article("f", "Chip export rules widen", ["NVDA", "SMH"], "2026-12-12T12:00:00Z"));
    const r = clusterArticles([near, far], [ev]);
    expect(r.assignments.get("n")).toBe("ev1");
    expect(r.assignments.get("f")).toMatch(/^new:/);
  });

  it("matches on wording, category and tickers when keys differ", () => {
    expect(jaccard(titleTokens("Freight rates rise as carriers avoid Red Sea"), titleTokens("Carriers avoid the Red Sea as freight rates rise"))).toBeGreaterThan(0.8);
    const ev: CandidateEvent = { id: "ev1", clusterKey: "something-else", category: "geopolitics", region: "middle_east", tickers: ["ZIM"], title: "Freight rates rise as carriers avoid Red Sea", occurredAt: t0, storyId: null };
    const a = classified(article("a", "Carriers avoid the Red Sea as freight rates rise", ["ZIM"], t1), { cluster_key: "other", category: "geopolitics" });
    expect(clusterArticles([a], [ev]).assignments.get("a")).toBe("ev1");
  });

  it("puts events into stories by category, region and shared tickers", () => {
    const e = (id: string, tickers: string[]): CandidateEvent => ({ id, clusterKey: id, category: "energy", region: "middle_east", tickers, title: id, occurredAt: t0, storyId: null });
    const now = Date.parse(t1);
    expect(pickStory(e("x", ["USO", "XLE"]), [{ id: "st", category: "energy", region: "middle_east", tickers: ["USO", "XLE", "FRO"], lastEventAt: t0 }], now)).toBe("st");
    expect(pickStory(e("x", ["USO"]), [{ id: "st", category: "energy", region: "middle_east", tickers: ["USO", "XLE"], lastEventAt: t0 }], now)).toBeNull();
    expect(proposeStories([e("a", ["USO", "XLE"]), e("b", ["USO", "XLE", "FRO"]), e("c", ["XLE", "USO"])])).toHaveLength(1);
    expect(proposeStories([e("a", ["USO", "XLE"]), e("b", ["USO", "XLE"])])).toHaveLength(0);
  });

  it("confirms an event only with two reputable sources", () => {
    expect(statusFor(new Map([["a", 1], ["b", 2]]))).toBe("confirmed");
    expect(statusFor(new Map([["a", 1], ["b", 3]]))).toBe("developing");
    expect(statusFor(new Map([["a", 1]]))).toBe("developing");
  });
});

describe("sample wire", () => {
  it("is deterministic, flagged as sample, and only tags known tickers", () => {
    const now = Date.parse("2026-12-09T15:00:00Z");
    const a = wireArticles(now, now - 6 * 3_600_000);
    expect(a.length).toBeGreaterThan(5);
    expect(wireArticles(now, now - 6 * 3_600_000)).toEqual(a);
    expect(a.every((x) => x.is_sample && x.title.startsWith("Sample:") && x.url.startsWith("https://example.com/"))).toBe(true);
    for (const s of wireScenarios) for (const t of s.tickers) expect(tickerBySymbol.has(t), t).toBe(true);
  });
});

describe("provider mapping", () => {
  it("reads Massive daily bars under both timestamp conventions", () => {
    expect(aggDate(Date.parse("2025-06-23T04:00:00Z"))).toBe("2025-06-23"); // midnight ET
    expect(aggDate(Date.parse("2026-12-08T02:00:00Z"))).toBe("2026-12-08"); // 9 p.m. ET the evening before
  });

  it("maps Marketaux articles and filters weak entity matches", () => {
    const a = fromMarketaux({
      uuid: "u1",
      title: "Oil rises",
      description: "d",
      url: "https://news.example/1",
      published_at: "2026-12-09T12:00:00.000000Z",
      source: "news.example",
      entities: [{ symbol: "xom", match_score: 40, country: "us" }, { symbol: "BP.L", match_score: 50, country: "gb" }, { symbol: "CVX", match_score: 2, country: "us" }],
    });
    expect(a.tickers).toEqual(["XOM"]);
    expect(a.published_at).toBe("2026-12-09T12:00:00.000Z");
    expect(marketauxTime("2026-12-09T12:00:00.000Z")).toBe("2026-12-09T12:00:00");
  });
});

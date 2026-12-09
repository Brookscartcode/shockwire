import { clustering } from "@/config/ingest";
import { MS } from "@/lib/utils/time";
import type { ClassifiedArticle } from "./types";

/**
 * Clustering articles into events, and events into stories (BUILD_PROMPT 10.1, 10.5). Pure, so the rules
 * are unit-tested: an article joins an event inside the time window when the classifier gave the same
 * cluster key, or when category, tickers and headline wording all agree.
 */

export interface CandidateEvent {
  id: string;
  clusterKey: string | null;
  category: string;
  region: string;
  tickers: string[];
  title: string;
  occurredAt: string;
  storyId: string | null;
}

const STOP = new Set(["the", "a", "an", "of", "to", "in", "on", "for", "and", "or", "after", "as", "at", "by", "with", "from", "is", "are", "be", "its", "new", "sample", "says", "say", "amid", "over"]);

export function titleTokens(title: string): Set<string> {
  return new Set(
    title
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2 && !STOP.has(w))
      .map((w) => w.replace(/(ing|ed|es|s)$/, "")),
  );
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

function shared(a: string[], b: string[]): number {
  const s = new Set(a);
  return b.filter((x) => s.has(x)).length;
}

/** Score how well an article fits an event; 0 means no match. */
export function matchScore(a: ClassifiedArticle, e: CandidateEvent): number {
  const dt = Date.parse(a.publishedAt) - Date.parse(e.occurredAt);
  if (Math.abs(dt) > clustering.eventWindowHours * MS.hour) return 0;
  if (e.clusterKey && e.clusterKey === a.c.cluster_key) return 2;
  if (e.category !== a.c.category) return 0;
  const tickers = a.c.tickers.map((t) => t.symbol);
  if (shared(tickers, e.tickers) < clustering.minSharedTickers) return 0;
  const sim = jaccard(titleTokens(a.title), titleTokens(e.title));
  return sim >= clustering.titleSimilarity ? 1 + sim / 2 : 0;
}

export interface ClusterResult {
  /** Article id → event id (existing ids, or "new:N" for events to create). */
  assignments: Map<string, string>;
  /** New events, keyed by their temporary id, with the articles that formed them (oldest first). */
  created: Map<string, ClassifiedArticle[]>;
}

/** Assign event-worthy articles to existing or new events, oldest first so later reports join earlier ones. */
export function clusterArticles(articles: ClassifiedArticle[], existing: CandidateEvent[]): ClusterResult {
  const events = existing.map((e) => ({ ...e }));
  const assignments = new Map<string, string>();
  const created = new Map<string, ClassifiedArticle[]>();
  const sorted = [...articles].sort((x, y) => Date.parse(x.publishedAt) - Date.parse(y.publishedAt));
  for (const a of sorted) {
    let best: { e: CandidateEvent; s: number } | null = null;
    for (const e of events) {
      const s = matchScore(a, e);
      if (s > 0 && (!best || s > best.s)) best = { e, s };
    }
    if (best) {
      assignments.set(a.id, best.e.id);
      created.get(best.e.id)?.push(a);
      // Widen the event's ticker set so follow-up reports can still match.
      best.e.tickers = [...new Set([...best.e.tickers, ...a.c.tickers.map((t) => t.symbol)])];
      continue;
    }
    const id = `new:${created.size}`;
    created.set(id, [a]);
    assignments.set(a.id, id);
    events.push({
      id,
      clusterKey: a.c.cluster_key,
      category: a.c.category,
      region: a.c.region,
      tickers: a.c.tickers.map((t) => t.symbol),
      title: a.title,
      occurredAt: a.publishedAt,
      storyId: null,
    });
  }
  return { assignments, created };
}

export interface CandidateStory {
  id: string;
  category: string | null;
  region: string | null;
  tickers: string[];
  lastEventAt: string;
}

function storyFits(e: Pick<CandidateEvent, "category" | "region" | "tickers">, s: { category: string | null; region: string | null; tickers: string[] }): boolean {
  return s.category === e.category && s.region === e.region && shared(e.tickers, s.tickers) >= clustering.storySharedTickers;
}

/** The story an event belongs to, if any: same category and region, enough shared tickers, recent enough. */
export function pickStory(e: CandidateEvent, stories: CandidateStory[], nowMs: number): string | null {
  const recent = stories.filter((s) => nowMs - Date.parse(s.lastEventAt) <= clustering.storyWindowDays * MS.day && storyFits(e, s));
  recent.sort((a, b) => shared(e.tickers, b.tickers) - shared(e.tickers, a.tickers) || Date.parse(b.lastEventAt) - Date.parse(a.lastEventAt));
  return recent[0]?.id ?? null;
}

/** Groups of unstoried events that fit each other well enough to start a new story. */
export function proposeStories(unstoried: CandidateEvent[]): CandidateEvent[][] {
  const groups: CandidateEvent[][] = [];
  const used = new Set<string>();
  for (const seed of unstoried) {
    if (used.has(seed.id)) continue;
    const group = unstoried.filter((e) => !used.has(e.id) && (e.id === seed.id || storyFits(e, seed)));
    if (group.length >= clustering.minEventsForNewStory) {
      group.forEach((e) => used.add(e.id));
      groups.push(group);
    }
  }
  return groups;
}

import "server-only";
import { cacheLife } from "next/cache";
import { sectorEtfs } from "@/config/impact";
import { marketData } from "@/lib/providers";
import type { CandleRange, MoverQuery } from "@/lib/providers/types";
import {
  buildLeaderboard,
  getWorld,
  reactionSeries,
  analogOverlay,
  buildCalendar,
  reactionWindows,
  priceWithMarkers,
  hotspots,
  stories,
  tickerBySymbol,
} from "@/lib/providers/mock/world";
import { tapeLabels, tapeSymbols } from "@/lib/providers/mock/tickers";
import { playbooks } from "@/lib/providers/mock/playbooks";
import { MS } from "@/lib/utils/time";

/**
 * Server data layer. Every function returns a cached snapshot (BUILD_PROMPT 0: never fetch market data
 * per request in loops). Phase 2 moves events, posts and users to Postgres behind these same functions.
 */

const LIVE_WINDOW = 7 * MS.day;

export interface FeedExtras {
  reaction: ReturnType<typeof reactionSeries>;
  analog: { slug: string; title: string; occurredAt: string; symbol: string; movePct: number } | null;
}

export type FeedSnapshot = Awaited<ReturnType<typeof getFeedSnapshot>>;

export async function getFeedSnapshot() {
  "use cache";
  cacheLife("minutes");
  const world = getWorld(Date.now());
  const live = world.events
    .filter((e) => world.now - Date.parse(e.occurredAt) <= LIVE_WINDOW)
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
  const archive = world.events.filter((e) => world.now - Date.parse(e.occurredAt) > LIVE_WINDOW);
  const byId = new Map(world.events.map((e) => [e.id, e]));
  const extras: Record<string, FeedExtras> = {};
  for (const e of world.events) {
    const analog = e.analogId ? byId.get(e.analogId) : undefined;
    const analogTop = analog?.tickers[0];
    extras[e.id] = {
      reaction: reactionSeries(e, world.now),
      analog: analog && analogTop
        ? { slug: analog.slug, title: analog.title.replace(/^Sample archive:\s*/, ""), occurredAt: analog.occurredAt, symbol: analogTop.symbol, movePct: analogTop.movePct }
        : null,
    };
  }
  return {
    now: world.now,
    live,
    archive,
    extras,
    stories,
    hotspots,
    playbooks,
    pulse: await getPulse(),
    demo: true,
  };
}

export async function getPulse() {
  "use cache";
  cacheLife("minutes");
  const md = marketData();
  const [gainers, losers] = await Promise.all([
    md.getMovers({ direction: "up", timeframe: "1D", view: "gainers", quality: true, limit: 4 }),
    md.getMovers({ direction: "down", timeframe: "1D", view: "losers", quality: true, limit: 4 }),
  ]);
  const slim = (m: (typeof gainers)[number]) => ({
    symbol: m.ticker.symbol,
    name: m.ticker.name,
    price: m.quote.price,
    changePct: m.quote.changePct,
  });
  return { gainers: gainers.map(slim), losers: losers.map(slim) };
}

export async function getTape() {
  "use cache";
  cacheLife("minutes");
  const md = marketData();
  const quotes = await md.getQuotes(tapeSymbols);
  const movers = await md.getMovers({ direction: "up", timeframe: "1D", view: "gainers", quality: true, limit: 3 });
  const losers = await md.getMovers({ direction: "down", timeframe: "1D", view: "losers", quality: true, limit: 3 });
  return [
    ...quotes.map((q) => ({ symbol: q.symbol, label: tapeLabels[q.symbol] ?? q.symbol, price: q.price, changePct: q.changePct })),
    ...[...movers, ...losers].map((m) => ({
      symbol: m.ticker.symbol,
      label: m.ticker.symbol,
      price: m.quote.price,
      changePct: m.quote.changePct,
    })),
  ];
}

export async function getMovers(query: MoverQuery) {
  "use cache";
  cacheLife("minutes");
  return marketData().getMovers(query);
}

export async function getSectors() {
  "use cache";
  cacheLife("days");
  const all = await marketData().listTickers();
  return [...new Set(all.filter((t) => t.kind === "stock").map((t) => t.sector))].sort();
}

export async function getWatchQuotes(symbols: string[]) {
  "use cache";
  cacheLife("minutes");
  const md = marketData();
  const quotes = await md.getQuotes(symbols);
  return quotes.map((q) => ({
    symbol: q.symbol,
    name: tickerBySymbol.get(q.symbol)?.name ?? q.symbol,
    price: q.price,
    changePct: q.changePct,
  }));
}

export async function getFloor() {
  "use cache";
  cacheLife("minutes");
  const world = getWorld(Date.now());
  return {
    now: world.now,
    posts: world.posts,
    users: world.users,
    weekly: buildLeaderboard(world, "weekly"),
    monthly: buildLeaderboard(world, "monthly"),
  };
}

export async function getEvent(slug: string) {
  "use cache";
  cacheLife("minutes");
  const world = getWorld(Date.now());
  const event = world.events.find((e) => e.slug === slug || e.id === slug) ?? null;
  if (!event) return null;
  const analog = event.analogId ? (world.events.find((e) => e.id === event.analogId) ?? null) : null;
  const story = event.storyId ? (stories.find((s) => s.id === event.storyId) ?? null) : null;
  const related = world.events
    .filter((e) => e.id !== event.id && (e.storyId === event.storyId || e.category === event.category))
    .slice(0, 4);
  const chart = reactionSeries(event, world.now);
  return {
    event,
    analog,
    story,
    related,
    now: world.now,
    reactions: reactionWindows(event, world.now),
    chart,
    analogChart: chart && analog ? analogOverlay(chart, analog) : null,
  };
}

export async function getStock(symbol: string) {
  "use cache";
  cacheLife("minutes");
  const md = marketData();
  const sym = symbol.toUpperCase();
  const ticker = await md.getProfile(sym);
  if (!ticker) return null;
  const [quote] = await md.getQuotes([sym]);
  const world = getWorld(Date.now());
  const events = world.events
    .filter((e) => e.tickers.some((t) => t.symbol === sym))
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
  const etf = sectorEtfs[ticker.sector];
  const peers = (await md.listTickers())
    .filter((t) => t.sector === ticker.sector && t.symbol !== sym && t.kind === "stock")
    .sort((a, b) => b.marketCap - a.marketCap)
    .slice(0, 4)
    .map((t) => t.symbol);
  const peerQuotes = await md.getQuotes(etf ? [...peers, etf] : peers);
  const [candles, intraday, earnings] = await Promise.all([
    md.getCandles(sym, "6M"),
    md.getCandles(sym, "1D"),
    md.getEarningsDate(sym),
  ]);
  const posts = world.posts.filter((p) => p.ticker === sym);
  const history = priceWithMarkers(sym, world);
  const why = events.find((e) => world.now - Date.parse(e.occurredAt) < 2 * MS.day && Math.sign(e.tickers.find((t) => t.symbol === sym)!.movePct) === Math.sign(quote.changePct));
  return {
    ticker,
    quote,
    events,
    peers: peerQuotes,
    candles,
    intraday,
    earnings,
    posts,
    users: world.users,
    now: world.now,
    history,
    why: why ? { title: why.title, slug: why.slug, summary: why.whyItMatters, sources: why.sources } : null,
  };
}

export async function getCandles(symbol: string, range: CandleRange) {
  "use cache";
  cacheLife("minutes");
  return marketData().getCandles(symbol, range);
}

export async function searchAll(query: string) {
  "use cache";
  cacheLife("minutes");
  const q = query.trim().toLowerCase();
  if (q.length < 1) return { tickers: [], events: [], stories: [], people: [] };
  const world = getWorld(Date.now());
  const tickers = await marketData().searchSymbols(query, 6);
  const events = world.events
    .filter((e) => e.title.toLowerCase().includes(q) || e.countries.some((c) => c.toLowerCase() === q))
    .slice(0, 5)
    .map((e) => ({ slug: e.slug, title: e.title, category: e.category }));
  const storyHits = stories.filter((s) => s.title.toLowerCase().includes(q)).slice(0, 3);
  const people = world.users
    .filter((u) => u.handle.includes(q) || u.displayName.toLowerCase().includes(q))
    .slice(0, 4)
    .map((u) => ({ handle: u.handle, displayName: u.displayName, avatar: u.avatar }));
  return {
    tickers: tickers.map((t) => ({ symbol: t.symbol, name: t.name })),
    events,
    stories: storyHits.map((s) => ({ slug: s.slug, title: s.title })),
    people,
  };
}

export async function getLandDotsPath() {
  "use cache";
  cacheLife("max");
  const { landDots } = await import("@/lib/geo/map");
  return landDots()
    .map(([x, y]) => `M${x} ${y}h1.7v1.7h-1.7z`)
    .join("");
}

/** Radar blips: hotspots with active (cyan) or developing (amber) events in the live window. */
export async function getRadar() {
  "use cache";
  cacheLife("minutes");
  const { project, MAP_W, MAP_H } = await import("@/lib/geo/map");
  const feed = await getFeedSnapshot();
  const blips = hotspots
    .map((h) => {
      const events = feed.live.filter((e) => e.hotspotId === h.id);
      if (!events.length) return null;
      const [x, y] = project(h.lat, h.lng);
      const developing = events.some((e) => e.status !== "confirmed");
      return {
        id: h.id,
        name: h.name,
        x,
        y,
        developing,
        count: events.length,
        maxImpact: Math.max(...events.map((e) => e.severityMeasured ?? e.severityPredicted)),
      };
    })
    .filter((b) => b !== null);
  return { width: MAP_W, height: MAP_H, dots: await getLandDotsPath(), blips };
}

export type RadarData = Awaited<ReturnType<typeof getRadar>>;

export async function listEventSlugs() {
  "use cache";
  cacheLife("hours");
  return getWorld(Date.now()).events.map((e) => e.slug);
}

export async function listStorySlugs() {
  "use cache";
  cacheLife("max");
  return stories.map((s) => s.slug);
}

/** A developing story: its summary, the assets to watch and every event in it, newest first. */
export async function getStory(slug: string) {
  "use cache";
  cacheLife("minutes");
  const story = stories.find((s) => s.slug === slug || s.id === slug) ?? null;
  if (!story) return null;
  const world = getWorld(Date.now());
  const events = world.events.filter((e) => e.storyId === story.id).sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
  const hotspot = story.hotspotId ? (hotspots.find((h) => h.id === story.hotspotId) ?? null) : null;
  const quotes = story.assetsToWatch.map((s) => world.quotes.get(s)).filter((q): q is NonNullable<typeof q> => Boolean(q));
  return { story, events, hotspot, quotes, now: world.now };
}

/** Earnings and macro releases around today, with expected and (once closed) measured moves. */
export async function getCalendar() {
  "use cache";
  cacheLife("minutes");
  const now = Date.now();
  return { items: buildCalendar(now), now };
}

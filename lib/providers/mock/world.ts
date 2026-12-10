import { breaking, sectorEtfs } from "@/config/impact";
import { momentumWeights } from "@/config/movers";
import type { EmotionTag } from "@/config/social";
import { levelForXp } from "@/config/xp";
import { calendarWindow, expectedMove, macroReleases } from "@/config/calendar";
import { measureImpact } from "@/lib/impact";
import { aiLimits } from "@/config/ai";
import { buildCoachInput, type CoachInput } from "@/lib/ai/coach-input";
import { outsideRange, tradePnl } from "@/lib/social/trade";
import { computeLeaderboard, tradeStats, type LeaderboardPeriod } from "@/lib/social/stats";
import type {
  Candle,
  Comment,
  EventTicker,
  LeaderboardRow,
  MarketEvent,
  Mover,
  Post,
  Quote,
  RiskFlag,
  TradeFields,
  UserProfile,
} from "@/lib/types";
import { businessDaysAgo, businessDaysBetween, demoNow, MS, utcDay } from "@/lib/utils/time";
import { gaussian, hashString, mulberry32 } from "@/lib/utils/random";
import { hotspots, sampleSources, seedEvents, stories } from "./events";
import { logOutcomes, logTheses, seedComments, seedPosts, seedUsers, tradeFocus, type SeedTrade } from "./social";
import { seedTickers, tickerBySymbol, type SeedTicker } from "./tickers";

/**
 * The mock world: a deterministic market and newsroom built from seeds and the demo clock.
 * Prices are a random walk per symbol (seeded by symbol) with event shocks applied on event days, so
 * the UI behaves like a live market without any API keys.
 */

const HISTORY_DAYS = 520;

export interface World {
  now: number;
  events: MarketEvent[];
  quotes: Map<string, Quote>;
  users: UserProfile[];
  posts: Post[];
  comments: Comment[];
}

// ---------- prices ----------

interface Shock {
  daysAgo: number;
  pct: number;
  /** For today's shocks: fraction of the move realized so far. */
  ramp: number;
}

const shocksBySymbol = new Map<string, Shock[]>();

function shocksFor(symbol: string, now: number): Shock[] {
  const key = `${symbol}:${Math.floor(now / MS.minute)}`;
  const cached = shocksBySymbol.get(key);
  if (cached) return cached;
  const list: Shock[] = [];
  for (const ev of seedEvents) {
    const t = ev.tickers.find((x) => x[0] === symbol);
    if (!t) continue;
    const occurred = now - ev.minutesAgo * MS.minute;
    const daysAgo = businessDaysBetween(now, occurred);
    const ramp = daysAgo === 0 ? Math.min(1, 0.35 + ev.minutesAgo / 120) : 1;
    list.push({ daysAgo, pct: t[2], ramp });
  }
  shocksBySymbol.set(key, list);
  return list;
}

function dailyVol(t: SeedTicker): number {
  if (t.kind === "index") return t.symbol === "VIXY" ? 0.035 : t.symbol === "IWM" ? 0.012 : 0.009;
  if (t.kind === "commodity") return 0.014;
  if (t.kind === "etf") return 0.011;
  const sizeFactor = t.marketCap > 200e9 ? 0.016 : t.marketCap > 20e9 ? 0.019 : 0.027;
  return sizeFactor * (0.6 + t.beta * 0.4);
}

interface History {
  /** Oldest first. Last element is today (partial). */
  candles: Candle[];
}

const historyCache = new Map<string, History>();

/** Daily candles; index HISTORY_DAYS is today. */
export function historyFor(symbol: string, now: number): History {
  const minuteKey = Math.floor(now / MS.minute);
  const key = `${symbol}:${minuteKey}`;
  const hit = historyCache.get(key);
  if (hit) return hit;
  if (historyCache.size > 4000) historyCache.clear();

  const t = tickerBySymbol.get(symbol);
  if (!t) throw new Error(`Unknown symbol ${symbol}`);
  const vol = dailyVol(t);
  const dayKey = utcDay(now) / MS.day;
  const shocks = shocksFor(symbol, now);
  const rnd = mulberry32(hashString(`${symbol}:history`));
  const drift = (rnd() - 0.42) * 0.0012;

  // Today's idiosyncratic move changes daily: a seeded jump for a few names, otherwise normal noise.
  const todayRnd = mulberry32(hashString(`${symbol}:${dayKey}`));
  const jump = t.kind === "stock" && todayRnd() < 0.07 ? (todayRnd() < 0.5 ? -1 : 1) * (0.04 + todayRnd() * 0.08) : 0;
  const todayNoise = gaussian(todayRnd) * vol * 0.8 + jump;

  const candles: Candle[] = [];
  let close = t.basePrice * (0.75 + rnd() * 0.3);
  for (let i = HISTORY_DAYS; i >= 0; i--) {
    const dayMs = businessDaysAgo(now, i);
    let r = i === 0 ? 0 : drift + gaussian(rnd) * vol;
    // Keep the long-run path anchored near the base price so the universe stays plausible.
    if (i > 0) r += (Math.log(t.basePrice) - Math.log(close)) * 0.02;
    for (const s of shocks) if (s.daysAgo === i && i > 0) r += s.pct / 100;
    const open = close * (1 + gaussian(rnd) * vol * 0.25);
    let next = close * Math.exp(r);
    if (i === 0) {
      // Today: idiosyncratic noise + today's event shocks scaled by how much has played out + tick noise.
      const minuteRnd = mulberry32(hashString(`${symbol}:${Math.floor(now / 15_000)}`));
      let todayR = todayNoise * dayProgress(now);
      for (const s of shocks) if (s.daysAgo === 0) todayR += (s.pct / 100) * s.ramp;
      todayR += gaussian(minuteRnd) * vol * 0.04;
      next = close * (1 + todayR);
    }
    const hi = Math.max(open, next) * (1 + Math.abs(gaussian(rnd)) * vol * 0.35);
    const lo = Math.min(open, next) * (1 - Math.abs(gaussian(rnd)) * vol * 0.35);
    const v = Math.round(t.avgVolume * (0.7 + rnd() * 0.6) * (1 + Math.abs(r) * 25));
    candles.push({ t: Math.floor(dayMs / 1000), o: round(open), h: round(hi), l: round(lo), c: round(next), v });
    close = next;
  }
  const result = { candles };
  historyCache.set(key, result);
  return result;
}

/** Fraction of a 6.5h session elapsed, using a synthetic session clock so the demo is always "open". */
function dayProgress(now: number): number {
  const minutes = (now / MS.minute) % 390;
  return 0.35 + (minutes / 390) * 0.65;
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}

function sma(values: number[], n: number): number {
  const slice = values.slice(-n);
  return slice.reduce((a, b) => a + b, 0) / slice.length;
}

export function quoteFor(symbol: string, now: number): Quote {
  const t = tickerBySymbol.get(symbol)!;
  const { candles } = historyFor(symbol, now);
  const today = candles[candles.length - 1];
  const prev = candles[candles.length - 2];
  const closes = candles.map((c) => c.c);
  const last252 = candles.slice(-252);
  const price = today.c;
  const changePct = (price / prev.c - 1) * 100;
  const rnd = mulberry32(hashString(`${symbol}:rv:${utcDay(now)}`));
  const shockToday = shocksFor(symbol, now).some((s) => s.daysAgo === 0);
  const relVolume = round(
    Math.max(0.3, 0.6 + rnd() * 0.8 + Math.abs(changePct) * 0.35 + (shockToday ? 1.4 : 0)),
  );
  const ytdStartIdx = Math.max(0, candles.length - 1 - businessDaysBetween(now, Date.UTC(new Date(now).getUTCFullYear(), 0, 1)));
  return {
    symbol,
    price,
    prevClose: prev.c,
    open: today.o,
    dayHigh: Math.max(today.h, price),
    dayLow: Math.min(today.l, price),
    change: round(price - prev.c),
    changePct: round(changePct),
    volume: Math.round(t.avgVolume * relVolume * dayProgress(now)),
    relVolume,
    high52: round(Math.max(...last252.map((c) => c.h), price)),
    low52: round(Math.min(...last252.map((c) => c.l), price)),
    perf: {
      "1W": round((price / closes[closes.length - 6] - 1) * 100),
      "1M": round((price / closes[closes.length - 22] - 1) * 100),
      YTD: round((price / closes[ytdStartIdx] - 1) * 100),
    },
    sma20: round(sma(closes, 20)),
    sma50: round(sma(closes, 50)),
    gapPct: round((today.o / prev.c - 1) * 100),
    delayed: true,
    asOf: new Date(now).toISOString(),
  };
}

/** Intraday path for sparklines: 48 points from the previous close to the current price. */
export function intradaySpark(symbol: string, now: number): number[] {
  const q = quoteFor(symbol, now);
  const rnd = mulberry32(hashString(`${symbol}:spark:${utcDay(now)}`));
  const n = 48;
  const pts: number[] = [];
  let noise = 0;
  for (let i = 0; i <= n; i++) {
    const p = i / n;
    noise = noise * 0.8 + gaussian(rnd) * 0.25;
    const base = q.prevClose + (q.price - q.prevClose) * p;
    pts.push(round(base * (1 + (noise * Math.abs(q.changePct) * 0.08 + noise * 0.002) * Math.sin(p * Math.PI))));
  }
  pts[n] = q.price;
  return pts;
}

// ---------- events ----------

function buildEvents(now: number): MarketEvent[] {
  return seedEvents.map((s) => {
    const occurred = now - s.minutesAgo * MS.minute;
    const rnd = mulberry32(hashString(s.id));
    const tickers: EventTicker[] = s.tickers
      .map(([symbol, relation, movePct]) => {
        const shock = shocksFor(symbol, now).find((x) => x.pct === movePct);
        const realized = movePct * (shock?.ramp ?? 1);
        // Live drift since the event: realized shock plus the symbol's noise since then.
        const q = quoteFor(symbol, now);
        const extra = s.minutesAgo < MS.day / MS.minute ? q.changePct - realized : 0;
        const live = s.minutesAgo < 7 * 24 * 60 ? realized + extra * 0.3 : movePct;
        return { symbol, relation, confidence: round(0.6 + rnd() * 0.38), movePct: round(live) };
      })
      .sort((a, b) => Math.abs(b.movePct) - Math.abs(a.movePct));

    const sessionPassed = businessDaysBetween(now, occurred) >= 1;
    const spy = s.tickers.find((x) => x[0] === "SPY")?.[2] ?? 0;
    const severityMeasured = sessionPassed
      ? measureImpact(
          s.tickers.map(([symbol, relation, movePct]) => ({
            symbol,
            relation,
            movePct,
            kind: tickerBySymbol.get(symbol)!.kind,
          })),
          spy,
        )
      : null;

    const minutesSince = s.minutesAgo;
    const status =
      minutesSince <= breaking.windowMinutes && s.severity >= breaking.minLevel ? "breaking" : s.baseStatus;

    const sources = Array.from({ length: Math.min(s.sourceCount, sampleSources.length) }, (_, i) => {
      const name = sampleSources[(hashString(s.id) + i) % sampleSources.length];
      return { name, url: `https://example.com/sample/${s.id}/${i + 1}` };
    });

    return {
      id: s.id,
      slug: `${s.id}-${slugify(s.title)}`,
      title: s.title,
      summary: s.summary,
      whyItMatters: s.why,
      category: s.category,
      eventType: s.eventType,
      region: s.region,
      countries: s.countries,
      lat: s.lat,
      lng: s.lng,
      severityPredicted: s.severity,
      severityMeasured,
      baseStatus: s.baseStatus,
      status,
      occurredAt: new Date(occurred).toISOString(),
      storyId: s.storyId,
      hotspotId: s.hotspotId,
      isSample: true,
      tickers,
      sources,
      analogId: s.analogId ?? null,
      humanImpactNote: s.humanImpact ?? null,
      prediction: s.prediction
        ? {
            id: `pr-${s.id}`,
            question: s.prediction.question,
            symbol: s.prediction.symbol,
            resolvesAt: new Date(now + s.prediction.daysToResolve * MS.day).toISOString(),
            yesPct: Math.round(35 + rnd() * 35),
            votes: Math.round(400 + rnd() * 4000),
          }
        : null,
      engagement: {
        saves: Math.round(rnd() * 900 * s.severity),
        shares: Math.round(rnd() * 300 * s.severity),
        comments: Math.round(rnd() * 120 * s.severity),
        reactions: Math.round(rnd() * 1500 * s.severity),
      },
    } satisfies MarketEvent;
  });
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/^sample archive:\s*/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60)
    .replace(/-$/, "");
}

// ---------- social ----------

function tradeFields(seed: SeedTrade, now: number): TradeFields {
  const { candles } = historyFor(seed.symbol, now);
  const at = (daysAgo: number) => candles[candles.length - 1 - daysAgo];
  const entryCandle = at(seed.entryDaysAgo);
  // Seeds give fills relative to the close. Small factors land inside the day's range; a large one
  // (p-13's 1.3) is a deliberate bad fill that should carry the "outside the day's range" flag.
  const fill = (c: Candle, factor: number) =>
    round(Math.abs(factor - 1) >= 0.2 ? c.c * factor : Math.min(c.h, Math.max(c.l, c.c * factor)));
  const entryPrice = fill(entryCandle, seed.entryFactor);
  const open = seed.exitDaysAgo === null;
  const exitCandle = open ? candles[candles.length - 1] : at(seed.exitDaysAgo!);
  const exitPrice = open ? exitCandle.c : fill(exitCandle, seed.exitFactor ?? 1);
  return {
    symbol: seed.symbol,
    direction: seed.direction,
    instrument: seed.instrument,
    option: seed.option
      ? {
          strike: round(entryPrice * (1 + seed.option.strikeOffsetPct / 100)),
          expiry: new Date(entryCandle.t * 1000 + seed.option.expiryDays * MS.day).toISOString(),
          right: seed.option.right,
        }
      : null,
    entryDate: new Date(entryCandle.t * 1000).toISOString(),
    entryPrice,
    exitDate: open ? null : new Date(exitCandle.t * 1000).toISOString(),
    exitPrice: open ? null : exitPrice,
    sizePct: seed.sizePct,
    pnlPct: tradePnl(seed.direction, seed.instrument, entryPrice, exitPrice),
    open,
    outsideRange: outsideRange(entryPrice, entryCandle) || (!open && outsideRange(exitPrice, exitCandle)),
    emotion: seed.emotion,
  };
}

function buildComments(now: number): Comment[] {
  const postTime = new Map(seedPosts.map((p) => [p.id, now - p.hoursAgo * MS.hour]));
  return seedComments.map((c) => ({
    id: c.id,
    postId: c.postId,
    authorId: c.authorId,
    parentId: c.parentId ?? null,
    body: c.body ?? "",
    isFeedback: Boolean(c.feedback),
    didWell: c.feedback?.didWell ?? null,
    doBetter: c.feedback?.doBetter ?? null,
    helpful: Boolean(c.helpful),
    createdAt: new Date(Math.min(now, postTime.get(c.postId)! + c.hoursAfter * MS.hour)).toISOString(),
    status: "published",
  }));
}

function buildPosts(now: number, comments: Comment[]): Post[] {
  const counts = new Map<string, { comments: number; helpful: number }>();
  for (const c of comments) {
    const n = counts.get(c.postId) ?? { comments: 0, helpful: 0 };
    n.comments++;
    if (c.helpful) n.helpful++;
    counts.set(c.postId, n);
  }
  const featured: Post[] = seedPosts.map((p) => ({
    id: p.id,
    type: p.type,
    authorId: p.authorId,
    createdAt: new Date(now - p.hoursAgo * MS.hour).toISOString(),
    ticker: p.ticker,
    title: p.title,
    body: p.body,
    thesis: p.thesis ?? null,
    outcome: p.outcome ?? null,
    trade: p.trade ? tradeFields(p.trade, now) : null,
    poll: p.poll
      ? { question: p.poll.question, options: p.poll.options.map(([label, votes], i) => ({ id: `${p.id}-o${i}`, label, votes })) }
      : null,
    verified: false,
    status: "published",
    isSample: true,
    reactions: p.reactions,
    commentCount: counts.get(p.id)?.comments ?? 0,
    helpfulFeedback: counts.get(p.id)?.helpful ?? 0,
    debrief: p.debrief ?? null,
  }));
  return [...featured, ...buildTradeLogs(now)].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

/** Older closed trades per user, priced from the mock market, so stats and leaderboards are computed. */
function buildTradeLogs(now: number): Post[] {
  const out: Post[] = [];
  for (const [userId, focus] of Object.entries(tradeFocus)) {
    const rnd = mulberry32(hashString(`${userId}:log`));
    for (let i = 0; i < focus.trades; i++) {
      const symbol = focus.symbols[Math.floor(rnd() * focus.symbols.length)];
      // Exits lean recent, so weekly boards have entries; entries 1 to 5 sessions before the exit.
      const exitDaysAgo = 1 + Math.floor(Math.pow(rnd(), 1.6) * 17);
      const entryDaysAgo = exitDaysAgo + 1 + Math.floor(rnd() * 5);
      const { candles } = historyFor(symbol, now);
      const entryCandle = candles[candles.length - 1 - entryDaysAgo];
      const exitCandle = candles[candles.length - 1 - exitDaysAgo];
      const direction = rnd() < 0.15 ? "short" : "long";
      // Skilled traders exit nearer the favorable end of the day's range; all fills stay inside it.
      const u = Math.min(0.98, Math.max(0.02, focus.skill + (rnd() - 0.5) * 0.7));
      const favorable = direction === "long" ? u : 1 - u;
      const exitPrice = round(exitCandle.l + (exitCandle.h - exitCandle.l) * favorable);
      const entryPrice = round(entryCandle.l + (entryCandle.h - entryCandle.l) * (0.3 + rnd() * 0.4));
      const pnlPct = tradePnl(direction, "shares", entryPrice, exitPrice);
      const emotion: EmotionTag =
        focus.skill >= 0.6 ? (["patience", "discipline", "conviction"] as const)[i % 3] : (["fomo", "conviction", "revenge", "boredom"] as const)[i % 4];
      const [lo, hi] = focus.sizePct;
      const closedAt = Math.min(now - MS.hour, exitCandle.t * 1000 + 20 * MS.hour);
      out.push({
        id: `l-${userId.slice(2)}-${String(i + 1).padStart(2, "0")}`,
        type: "trade",
        authorId: userId,
        createdAt: new Date(closedAt).toISOString(),
        ticker: symbol,
        title: null,
        body: "",
        thesis: logTheses[Math.floor(rnd() * logTheses.length)],
        outcome: (pnlPct >= 0 ? logOutcomes.win : logOutcomes.loss)[Math.floor(rnd() * 3)],
        trade: {
          symbol,
          direction,
          instrument: "shares",
          option: null,
          entryDate: new Date(entryCandle.t * 1000).toISOString(),
          entryPrice,
          exitDate: new Date(exitCandle.t * 1000).toISOString(),
          exitPrice,
          sizePct: Math.round(lo + rnd() * (hi - lo)),
          pnlPct,
          open: false,
          outsideRange: false,
          emotion,
        },
        poll: null,
        verified: false,
        status: "published",
        isSample: true,
        reactions: rnd() < 0.5 ? { smart_risk: 1 + Math.floor(rnd() * 6) } : {},
        commentCount: 0,
        helpfulFeedback: 0,
        debrief: null,
      });
    }
  }
  return out;
}

function buildUsers(posts: Post[], comments: Comment[]): UserProfile[] {
  return seedUsers.map((u) => ({
    ...u,
    level: levelForXp(u.xp),
    stats: {
      ...tradeStats(posts.filter((p) => p.authorId === u.id)),
      predictionAccuracy: u.stats.predictionAccuracy,
      helpfulGiven: comments.filter((c) => c.authorId === u.id && c.helpful).length,
    },
  }));
}

// ---------- world ----------

const worldCache = new Map<number, World>();

export function getWorld(nowMs: number): World {
  const now = demoNow(nowMs);
  const hit = worldCache.get(now);
  if (hit) return hit;
  if (worldCache.size > 5) worldCache.clear();
  const quotes = new Map<string, Quote>();
  for (const t of seedTickers) quotes.set(t.symbol, quoteFor(t.symbol, now));
  const comments = buildComments(now);
  const posts = buildPosts(now, comments);
  const world: World = {
    now,
    events: buildEvents(now),
    quotes,
    users: buildUsers(posts, comments),
    posts,
    comments,
  };
  worldCache.set(now, world);
  return world;
}

export { hotspots, stories };

// ---------- movers ----------

const riskByEventType: Record<string, RiskFlag> = {
  "Guidance cut": "guidance_cut",
  "Delivery miss": "earnings_miss",
  "Trial result": "earnings_miss",
  "Court ruling": "legal",
  "Bank stress": "offering",
};

export function buildMover(symbol: string, world: World, movePct: number, timeframe: string): Omit<Mover, "rank"> {
  const ticker = tickerBySymbol.get(symbol)!;
  const quote = world.quotes.get(symbol)!;
  const rnd = mulberry32(hashString(`${symbol}:mover:${utcDay(world.now)}`));
  const linked = world.events
    .filter((e) => e.tickers.some((t) => t.symbol === symbol) && world.now - Date.parse(e.occurredAt) < 3 * MS.day)
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
  // The catalyst is the most recent linked event that pushed the stock in today's direction.
  const ev = linked.find((e) => {
    const t = e.tickers.find((x) => x.symbol === symbol)!;
    return Math.sign(t.movePct) === Math.sign(quote.changePct);
  });
  const catalyst = ev ? { text: ev.title, sourceCount: ev.sources.length, eventSlug: ev.slug } : null;

  const spy = world.quotes.get("SPY")!.changePct;
  const etfSymbol = sectorEtfs[ticker.sector] ?? "SPY";
  const sectorMove = world.quotes.get(etfSymbol)?.changePct ?? spy;
  const market = round(spy * ticker.beta);
  const sector = round(etfSymbol === "SPY" ? 0 : sectorMove - spy);
  const stock = round(quote.changePct - market - sector);

  const up = movePct >= 0;
  const with20 = up ? quote.price > quote.sma20 : quote.price < quote.sma20;
  const with50 = up ? quote.price > quote.sma50 : quote.price < quote.sma50;
  const trend = (with20 ? 0.5 : 0) + (with50 ? 0.5 : 0);
  const w = momentumWeights;
  const momentum = Math.round(
    100 *
      (w.move * Math.min(1, Math.abs(movePct) / (timeframe === "1D" ? 10 : 30)) +
        w.relativeVolume * Math.min(1, Math.max(0, (quote.relVolume - 1) / 3)) +
        w.trend * trend +
        w.catalyst * (catalyst ? 1 : 0)),
  );

  const posts = world.posts.filter((p) => p.ticker === symbol).length;
  const riskFlags: RiskFlag[] = [];
  for (const e of linked) {
    const flag = riskByEventType[e.eventType];
    if (flag && quote.changePct < 0 && !riskFlags.includes(flag)) riskFlags.push(flag);
  }
  if (quote.changePct < -4 && !catalyst && rnd() < 0.5) riskFlags.push("downgrade");

  return {
    ticker,
    quote,
    movePct,
    sparkline: timeframe === "1D" ? intradaySpark(symbol, world.now) : historyFor(symbol, world.now).candles.slice(-(timeframe === "1W" ? 6 : timeframe === "1M" ? 22 : 120)).map((c) => c.c),
    catalyst,
    bullShare: Math.round(Math.min(92, Math.max(8, 50 + movePct * 3 + (rnd() - 0.5) * 30))),
    momentum,
    mentions: posts * 40 + linked.length * 120 + Math.round(rnd() * 80),
    riskFlags,
    attribution: { market, sector, stock, sectorEtf: etfSymbol },
    drawdownPct: round((quote.price / quote.high52 - 1) * 100),
  };
}

// ---------- leaderboard ----------

export function buildLeaderboard(world: World, period: LeaderboardPeriod): LeaderboardRow[] {
  return computeLeaderboard(world.posts, world.users, world.now, period);
}

export { tickerBySymbol, seedTickers };

/** A live tick on top of the minute snapshot, for client polling (changes every 5 seconds). */
export function liveQuote(symbol: string, nowMs: number): Quote {
  const base = quoteFor(symbol, demoNow(nowMs));
  const t = tickerBySymbol.get(symbol)!;
  const rnd = mulberry32(hashString(`${symbol}:tick:${Math.floor(nowMs / 5000)}`));
  const price = round(base.price * (1 + gaussian(rnd) * dailyVol(t) * 0.02));
  const change = round(price - base.prevClose);
  return {
    ...base,
    price,
    change,
    changePct: round((price / base.prevClose - 1) * 100),
    dayHigh: Math.max(base.dayHigh, price),
    dayLow: Math.min(base.dayLow, price),
    asOf: new Date(nowMs).toISOString(),
  };
}

export interface ReactionSeries {
  symbol: string;
  points: number[];
  /** Index of the point nearest the event time. */
  markerIndex: number;
  intraday: boolean;
}

/** Price path of the most-affected asset around the event, with the event marker. */
export function reactionSeries(event: MarketEvent, now: number): ReactionSeries | null {
  const top = event.tickers[0];
  if (!top) return null;
  const occurred = Date.parse(event.occurredAt);
  const days = businessDaysBetween(now, occurred);
  if (days === 0) {
    // Intraday: quiet drift before the event, then the reaction plays out to the move since the event.
    const n = 48;
    const minutesSince = (now - occurred) / MS.minute;
    const markerIndex = Math.max(3, Math.min(n - 3, Math.round(n - minutesSince / 8)));
    const rnd = mulberry32(hashString(`${event.id}:reaction`));
    const t = tickerBySymbol.get(top.symbol)!;
    const vol = dailyVol(t) * 0.12;
    const points: number[] = [];
    let level = 100;
    let noise = 0;
    for (let i = 0; i <= n; i++) {
      noise = noise * 0.7 + gaussian(rnd) * vol * 100;
      if (i <= markerIndex) {
        level = 100 + noise * 0.6;
      } else {
        const p = (i - markerIndex) / (n - markerIndex);
        level = 100 * (1 + (top.movePct / 100) * (1 - Math.pow(1 - p, 2.2))) + noise * 0.5;
      }
      points.push(round(level));
    }
    return { symbol: top.symbol, points, markerIndex, intraday: true };
  }
  if (days > HISTORY_DAYS - 10) return null;
  const { candles } = historyFor(top.symbol, now);
  const end = candles.length;
  const eventIdx = end - 1 - days;
  const start = Math.max(0, eventIdx - 6);
  const stop = Math.min(end, eventIdx + 16);
  const points = candles.slice(start, stop).map((c) => c.c);
  return { symbol: top.symbol, points, markerIndex: eventIdx - start, intraday: false };
}

export interface AnalogOverlay {
  /** Same length and event index as the current series, rebased so both start at the event price. */
  points: number[];
  symbol: string;
  movePct: number;
  title: string;
  slug: string;
  occurredAt: string;
}

/**
 * "Last time this happened", drawn on the current chart: the analog's reaction for the same symbol
 * (or its most-affected asset), rebased to the current event price and stretched to the same window.
 * The mock world has no candles that old, so the path is shaped from the analog's measured move.
 */
export function analogOverlay(series: ReactionSeries, analog: MarketEvent): AnalogOverlay | null {
  const pick = analog.tickers.find((t) => t.symbol === series.symbol) ?? analog.tickers[0];
  if (!pick) return null;
  const n = series.points.length;
  const m = series.markerIndex;
  const base = series.points[m];
  const rnd = mulberry32(hashString(`${analog.id}:${series.symbol}:overlay`));
  const vol = (tickerBySymbol.get(pick.symbol) ? dailyVol(tickerBySymbol.get(pick.symbol)!) : 0.015) * (series.intraday ? 0.1 : 0.5);
  let noise = 0;
  const points = Array.from({ length: n }, (_, i) => {
    noise = noise * 0.6 + gaussian(rnd) * vol;
    if (i <= m) return round(base * (1 + noise * 0.4 * ((i + 1) / (m + 1))));
    const p = (i - m) / Math.max(1, n - 1 - m);
    return round(base * (1 + (pick.movePct / 100) * (1 - Math.pow(1 - p, 2)) + noise * 0.5));
  });
  points[m] = base;
  return {
    points,
    symbol: pick.symbol,
    movePct: pick.movePct,
    title: analog.title.replace(/^Sample archive:\s*/, ""),
    slug: analog.slug,
    occurredAt: analog.occurredAt,
  };
}

export type ReactionWindow = "first" | "d1" | "d5" | "d20";
export interface ReactionRow {
  symbol: string;
  relation: EventTicker["relation"];
  windows: Record<ReactionWindow, { raw: number; adjusted: number } | null>;
}

/**
 * Reaction windows per BUILD_PROMPT 11.4: baseline P0 is the last close before the event; windows are the
 * first session after the event, then +1, +5 and +20 trading days. Adjusted = raw − SPY over the same window.
 * A window that hasn't matured yet is null.
 */
export function reactionWindows(event: MarketEvent, now: number): ReactionRow[] {
  const occurred = Date.parse(event.occurredAt);
  const daysAgo = businessDaysBetween(now, occurred);
  const spy = historyFor("SPY", now).candles;
  const offsets: Record<ReactionWindow, number> = { first: 0, d1: 1, d5: 5, d20: 20 };
  const calc = (candles: Candle[]) => {
    const end = candles.length - 1;
    const firstIdx = end - daysAgo;
    const baseIdx = firstIdx - 1;
    if (baseIdx < 0) return null;
    const out = {} as Record<ReactionWindow, number | null>;
    for (const [k, off] of Object.entries(offsets) as [ReactionWindow, number][]) {
      const idx = firstIdx + off;
      // Today's candle is still forming; a window needs a completed session.
      out[k] = idx < end || (idx === end && k === "first" && daysAgo === 0) ? (candles[idx].c / candles[baseIdx].c - 1) * 100 : null;
    }
    return out;
  };
  const spyW = calc(spy);
  return event.tickers.map((t) => {
    const w = calc(historyFor(t.symbol, now).candles);
    const windows = {} as ReactionRow["windows"];
    for (const k of Object.keys(offsets) as ReactionWindow[]) {
      const raw = w?.[k];
      const s = spyW?.[k];
      windows[k] = raw === null || raw === undefined ? null : { raw: round(raw), adjusted: round(raw - (s ?? 0)) };
    }
    return { symbol: t.symbol, relation: t.relation, windows };
  });
}

/** 6-month daily closes with markers for events that touched the symbol. */
export function priceWithMarkers(symbol: string, world: World, days = 126) {
  const { candles } = historyFor(symbol, world.now);
  const slice = candles.slice(-days);
  const startT = slice[0].t * 1000;
  const markers = world.events
    .filter((e) => e.tickers.some((t) => t.symbol === symbol) && Date.parse(e.occurredAt) >= startT)
    .map((e) => {
      const idx = slice.length - 1 - businessDaysBetween(world.now, Date.parse(e.occurredAt));
      return { index: Math.max(0, idx), slug: e.slug, title: e.title, category: e.category };
    });
  return { closes: slice.map((c) => c.c), times: slice.map((c) => c.t), markers };
}

/** Coach input for a trade post, from the mock market and the sample events. */
export function coachInputFor(world: World, post: Post): CoachInput | null {
  const t = post.trade;
  const ticker = t ? tickerBySymbol.get(t.symbol) : undefined;
  if (!t || !ticker) return null;
  const etf = sectorEtfs[ticker.sector] ?? "";
  const events = world.events
    .filter((e) => e.tickers.some((x) => x.symbol === t.symbol))
    .map((e) => ({ id: e.id, title: e.title, occurredAt: e.occurredAt, movePct: e.tickers.find((x) => x.symbol === t.symbol)!.movePct }));
  return buildCoachInput({
    symbol: t.symbol,
    name: ticker.name,
    trade: t,
    thesis: post.thesis,
    outcome: post.outcome,
    candles: historyFor(t.symbol, world.now).candles,
    spyCandles: historyFor("SPY", world.now).candles,
    sectorEtf: etf && etf !== t.symbol && tickerBySymbol.has(etf) ? etf : "",
    sectorCandles: etf && tickerBySymbol.has(etf) ? historyFor(etf, world.now).candles : [],
    events,
    earningsDate: null,
    now: world.now,
    maxCandles: aiLimits.coachMaxCandles,
    maxEvents: aiLimits.coachMaxEvents,
  });
}

export { outsideRange, tradePnl };

export interface CalendarItem {
  id: string;
  kind: "earnings" | "macro";
  title: string;
  symbol: string;
  /** The trading day (UTC midnight, ISO). */
  day: string;
  time: string;
  expectedMovePct: number;
  /** Close-to-close move on the reaction day; null until that session has closed. */
  measuredPct: number | null;
}

/**
 * Scheduled releases around today: earnings for a rotating set of companies and the usual macro
 * releases. Sample schedule, regenerated each week; past items carry the measured reaction.
 */
export function buildCalendar(now: number): CalendarItem[] {
  const week = Math.floor(utcDay(now) / (7 * MS.day));
  const rnd = mulberry32(hashString(`calendar:${week}`));
  const dayAt = (offset: number) => (offset >= 0 ? businessDaysAhead(now, offset) : businessDaysAgo(now, -offset));
  const measured = (symbol: string, offset: number, afterClose: boolean) => {
    const reactOffset = offset + (afterClose ? 1 : 0);
    if (reactOffset >= 0) return null;
    const c = historyFor(symbol, now).candles;
    const i = c.length - 1 + reactOffset;
    return i > 0 ? round((c[i].c / c[i - 1].c - 1) * 100) : null;
  };
  const items: CalendarItem[] = macroReleases.map((m) => ({
    id: `macro-${m.id}-${week}`,
    kind: "macro",
    title: m.title,
    symbol: m.symbol,
    day: new Date(dayAt(m.offset)).toISOString(),
    time: m.time,
    expectedMovePct: m.movePct,
    measuredPct: measured(m.symbol, m.offset, false),
  }));
  const stocks = seedTickers.filter((t) => t.kind === "stock");
  const picked = [...stocks].sort((a, b) => hashString(`${a.symbol}:${week}`) - hashString(`${b.symbol}:${week}`)).slice(0, calendarWindow.earningsCount);
  const span = calendarWindow.pastDays + calendarWindow.aheadDays;
  for (const t of picked) {
    const offset = Math.floor(rnd() * (span + 1)) - calendarWindow.pastDays;
    const afterClose = rnd() < 0.6;
    items.push({
      id: `earn-${t.symbol}-${week}`,
      kind: "earnings",
      title: `${t.name} earnings`,
      symbol: t.symbol,
      day: new Date(dayAt(offset)).toISOString(),
      time: afterClose ? "After close" : "Before open",
      expectedMovePct: round(dailyVol(t) * 100 * expectedMove.earningsVolMultiple),
      measuredPct: measured(t.symbol, offset, afterClose),
    });
  }
  return items.sort((a, b) => a.day.localeCompare(b.day) || a.kind.localeCompare(b.kind) || a.symbol.localeCompare(b.symbol));
}

function businessDaysAhead(ms: number, n: number): number {
  let d = utcDay(ms);
  let left = n;
  while (left > 0 || [0, 6].includes(new Date(d).getUTCDay())) {
    d += MS.day;
    if (![0, 6].includes(new Date(d).getUTCDay())) left--;
  }
  return d;
}

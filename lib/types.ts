import type { CategoryId, RegionId } from "@/config/feed";
import type { ImpactLevel } from "@/config/impact";
import type { PlanId } from "@/config/plans";
import type { EmotionTag, ReactionId } from "@/config/social";

export type AssetKind = "stock" | "etf" | "index" | "commodity";

export interface Ticker {
  symbol: string;
  name: string;
  exchange: string;
  sector: string;
  industry: string;
  kind: AssetKind;
  /** USD */
  marketCap: number;
  avgVolume: number;
  beta: number;
  pe: number | null;
  eps: number | null;
  dividendYield: number | null;
  revenueGrowth: number | null;
}

export interface Quote {
  symbol: string;
  price: number;
  prevClose: number;
  open: number;
  dayHigh: number;
  dayLow: number;
  change: number;
  changePct: number;
  volume: number;
  /** volume ÷ average volume at this time of day */
  relVolume: number;
  high52: number;
  low52: number;
  /** % change over the timeframes shown in movers */
  perf: { "1W": number; "1M": number; YTD: number };
  sma20: number;
  sma50: number;
  /** Today's gap at the open, % */
  gapPct: number;
  delayed: boolean;
  asOf: string;
}

export interface Candle {
  /** epoch seconds */
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export type EventStatus = "breaking" | "developing" | "confirmed";
export type TickerRelation = "direct" | "sector" | "supplier" | "competitor" | "commodity_proxy";

export interface EventTicker {
  symbol: string;
  relation: TickerRelation;
  confidence: number;
  /** Move since the event, % */
  movePct: number;
}

export interface SourceRef {
  name: string;
  url: string;
}

export interface PredictionQuestion {
  id: string;
  question: string;
  symbol: string;
  resolvesAt: string;
  yesPct: number;
  votes: number;
}

export interface MarketEvent {
  id: string;
  slug: string;
  title: string;
  summary: string;
  whyItMatters: string;
  category: CategoryId;
  eventType: string;
  region: RegionId;
  countries: string[];
  lat: number;
  lng: number;
  severityPredicted: ImpactLevel;
  severityMeasured: ImpactLevel | null;
  /** Editorial status before the Breaking window is applied. */
  baseStatus: "developing" | "confirmed";
  status: EventStatus;
  occurredAt: string;
  storyId: string | null;
  hotspotId: string | null;
  isSample: boolean;
  tickers: EventTicker[];
  sources: SourceRef[];
  analogId: string | null;
  humanImpactNote: string | null;
  prediction: PredictionQuestion | null;
  /** Engagement used by ranking: saves, shares, dwell. */
  engagement: { saves: number; shares: number; comments: number; reactions: number };
}

export interface Story {
  id: string;
  slug: string;
  title: string;
  summary: string;
  hotspotId: string | null;
  assetsToWatch: string[];
}

export interface Hotspot {
  id: string;
  name: string;
  lat: number;
  lng: number;
  exposure: string[];
}

export interface Catalyst {
  text: string;
  sourceCount: number;
  eventSlug: string | null;
}

export type RiskFlag =
  | "earnings_miss"
  | "guidance_cut"
  | "downgrade"
  | "offering"
  | "legal"
  | "halt";

export interface Mover {
  rank: number;
  ticker: Ticker;
  quote: Quote;
  /** The move for the selected timeframe, % */
  movePct: number;
  sparkline: number[];
  catalyst: Catalyst | null;
  bullShare: number;
  momentum: number;
  mentions: number;
  riskFlags: RiskFlag[];
  /** Split of today's move: market, sector, stock-specific (percentage points). */
  attribution: { market: number; sector: number; stock: number; sectorEtf: string };
  drawdownPct: number;
}

export interface UserProfile {
  id: string;
  handle: string;
  displayName: string;
  avatar: number;
  bio: string;
  xp: number;
  level: number;
  streak: number;
  plan: PlanId;
  badges: string[];
  followers: number;
  following: number;
  joinedDaysAgo: number;
  /** Seeded sample trader. Mock-world users are all samples; undefined means sample. */
  isSample?: boolean;
  stats: {
    tradesPosted: number;
    winRate: number;
    avgReturn: number;
    bestTrade: number;
    predictionAccuracy: number;
    helpfulGiven: number;
  };
}

export type PostType = "trade" | "idea" | "lesson" | "poll";

export interface TradeFields {
  symbol: string;
  direction: "long" | "short";
  instrument: "shares" | "option";
  option: { strike: number; expiry: string; right: "call" | "put" } | null;
  entryDate: string;
  entryPrice: number;
  exitDate: string | null;
  exitPrice: number | null;
  sizePct: number | null;
  /** Computed, never typed. Open positions use the live price. */
  pnlPct: number;
  open: boolean;
  outsideRange: boolean;
  emotion: EmotionTag;
}

export type CoachVerdict = "skilled_win" | "lucky_win" | "unlucky_loss" | "avoidable_loss" | "breakeven" | "too_early";

/** The short form a published debrief shows on a post card. */
export interface CoachDebrief {
  verdict: CoachVerdict;
  headline: string;
  lesson: string;
}

/** A full AI Coach review (BUILD_PROMPT 10.3). */
export interface CoachReview extends CoachDebrief {
  wentRight: string[];
  toImprove: string[];
  riskCheck: { sizing: string; exitPlan: string; concentration: string };
  eventContext: { eventId: string; note: string }[];
  tags: string[];
}

export interface StoredReview {
  postId: string;
  review: CoachReview;
  model: string;
  promptVersion: string;
  isCanned: boolean;
  visibility: "private" | "public";
  createdAt: string;
}

export interface Comment {
  id: string;
  postId: string;
  authorId: string;
  parentId: string | null;
  body: string;
  isFeedback: boolean;
  didWell: string | null;
  doBetter: string | null;
  helpful: boolean;
  createdAt: string;
  /** Only the author sees their own held comments. */
  status: "published" | "review" | "blocked" | "removed";
}

export interface Post {
  id: string;
  type: PostType;
  authorId: string;
  createdAt: string;
  ticker: string | null;
  title: string | null;
  body: string;
  thesis: string | null;
  outcome: string | null;
  trade: TradeFields | null;
  poll: { question: string; options: { id: string; label: string; votes: number }[] } | null;
  verified: boolean;
  status: "published" | "review" | "blocked" | "removed";
  isSample: boolean;
  reactions: Partial<Record<ReactionId, number>>;
  commentCount: number;
  helpfulFeedback: number;
  debrief: CoachDebrief | null;
}

export interface LeaderboardRow {
  rank: number;
  user: UserProfile;
  score: number;
  closedTrades: number;
  avgReturn: number;
  worstLoss: number;
}

export interface Playbook {
  slug: string;
  title: string;
  /** 30-second version for the feed */
  bullets: string[];
  caveat: string;
}

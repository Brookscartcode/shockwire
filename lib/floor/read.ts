import "server-only";
import { connection } from "next/server";
import { floorFeed } from "@/config/social";
import type { ReactionId } from "@/config/social";
import { plans, type PlanId } from "@/config/plans";
import { levelForXp } from "@/config/xp";
import { coachReviewSchema } from "@/lib/ai/schemas";
import { getSession, type Session } from "@/lib/auth/session";
import { asAnon, asService, asUser, hasDatabase, type Db } from "@/lib/db";
import { getFloor } from "@/lib/data";
import { marketData } from "@/lib/providers";
import { coachInputFor, getWorld } from "@/lib/providers/mock/world";
import { tradePnl } from "@/lib/social/trade";
import { cannedCoachReview } from "@/lib/ai/coach-input";
import { coachPrompt } from "@/lib/ai/prompts/coach";
import { bestLessonOfWeek, leaderboardFromClosed } from "@/lib/social/stats";
import { filterFloor, type FloorFeed } from "@/lib/social/rank";
import { claimsFor } from "@/lib/auth/session";
import type { Comment, LeaderboardRow, Post, StoredReview, UserProfile } from "@/lib/types";

/**
 * Floor reads. With a database: posts, comments and people come from Postgres under RLS, and the
 * viewer's own reactions, votes and follows are overlaid. Without one: the seeded mock world, read-only.
 */

export interface FloorViewer {
  userId: string | null;
  isAdmin: boolean;
  reactions: Record<string, ReactionId>;
  pollVotes: Record<string, string>;
  following: string[];
}

export interface FloorData {
  source: "db" | "mock";
  now: number;
  posts: Post[];
  users: UserProfile[];
  weekly: LeaderboardRow[];
  monthly: LeaderboardRow[];
  bestLesson: Post | null;
  viewer: FloorViewer;
}

const guestViewer: FloorViewer = { userId: null, isAdmin: false, reactions: {}, pollVotes: {}, following: [] };

function as<T>(session: Session | null, fn: (c: Db) => Promise<T>) {
  return session ? asUser(claimsFor(session), fn) : asAnon(fn);
}

// ---------- row mapping ----------

interface PostRow {
  id: string;
  author_id: string;
  type: Post["type"];
  ticker: string | null;
  title: string | null;
  body: string;
  thesis: string | null;
  outcome: string | null;
  direction: "long" | "short" | null;
  instrument: "shares" | "option" | null;
  option_strike: string | null;
  option_expiry: Date | null;
  option_right: "call" | "put" | null;
  entry_at: Date | null;
  entry_price: string | null;
  exit_at: Date | null;
  exit_price: string | null;
  size_pct: string | null;
  pnl_pct: string | null;
  outside_range: boolean;
  emotion_tag: string | null;
  verified: boolean;
  status: Post["status"];
  comment_count: number;
  helpful_count: number;
  reaction_counts: Partial<Record<ReactionId, number>>;
  is_sample: boolean;
  created_at: Date;
  poll_options: { id: string; label: string; votes: number }[] | null;
  review_verdict: string | null;
  review_headline: string | null;
  review_lesson: string | null;
}

const POST_SELECT = `
  select p.*,
    (select json_agg(json_build_object('id', o.id::text, 'label', o.label, 'votes', o.votes) order by o.position)
       from public.poll_options o where o.post_id = p.id) as poll_options,
    r.verdict as review_verdict, r.payload ->> 'headline' as review_headline, r.payload ->> 'lesson' as review_lesson
  from public.posts p
  left join public.ai_reviews r on r.post_id = p.id and r.visibility = 'public'`;

function mapPost(r: PostRow, prices: Map<string, number>): Post {
  const n = (v: string | null) => (v === null ? null : Number(v));
  let trade: Post["trade"] = null;
  if (r.type === "trade" && r.ticker && r.direction && r.instrument && r.entry_at && r.entry_price) {
    const open = r.exit_at === null;
    const entry = Number(r.entry_price);
    const live = prices.get(r.ticker);
    trade = {
      symbol: r.ticker,
      direction: r.direction,
      instrument: r.instrument,
      option:
        r.instrument === "option" && r.option_strike && r.option_expiry && r.option_right
          ? { strike: Number(r.option_strike), expiry: r.option_expiry.toISOString(), right: r.option_right }
          : null,
      entryDate: r.entry_at.toISOString(),
      entryPrice: entry,
      exitDate: r.exit_at?.toISOString() ?? null,
      exitPrice: n(r.exit_price),
      sizePct: n(r.size_pct),
      // Open positions are marked to the live price; closed ones use the stored, server-computed P/L.
      pnlPct: open ? (live ? tradePnl(r.direction, r.instrument, entry, live) : 0) : Number(r.pnl_pct),
      open,
      outsideRange: r.outside_range,
      emotion: (r.emotion_tag ?? "conviction") as NonNullable<Post["trade"]>["emotion"],
    };
  }
  return {
    id: r.id,
    type: r.type,
    authorId: r.author_id,
    createdAt: r.created_at.toISOString(),
    ticker: r.ticker,
    title: r.type === "poll" ? null : r.title,
    body: r.body,
    thesis: r.thesis,
    outcome: r.outcome,
    trade,
    poll: r.type === "poll" ? { question: r.title ?? "", options: r.poll_options ?? [] } : null,
    verified: r.verified,
    status: r.status,
    isSample: r.is_sample,
    reactions: r.reaction_counts ?? {},
    commentCount: r.comment_count,
    helpfulFeedback: r.helpful_count,
    debrief:
      r.review_verdict && r.review_headline && r.review_lesson
        ? { verdict: r.review_verdict as NonNullable<Post["debrief"]>["verdict"], headline: r.review_headline, lesson: r.review_lesson }
        : null,
  };
}

async function livePrices(rows: PostRow[]): Promise<Map<string, number>> {
  const symbols = [...new Set(rows.filter((r) => r.type === "trade" && r.exit_at === null && r.ticker).map((r) => r.ticker!))];
  if (!symbols.length) return new Map();
  const quotes = await marketData().getQuotes(symbols);
  return new Map(quotes.map((q) => [q.symbol, q.price]));
}

async function loadUsers(c: Db, ids: string[]): Promise<UserProfile[]> {
  if (!ids.length) return [];
  const { rows } = await c.query(
    `select p.id, p.handle, p.display_name, p.bio, p.avatar_seed, p.plan, p.created_at, p.is_sample,
       s.xp, s.streak, s.predictions_made, s.predictions_correct,
       (select count(*) from public.follows f where f.followee_id = p.id)::int as followers,
       (select count(*) from public.follows f where f.follower_id = p.id)::int as following,
       (select count(*) from public.comments c where c.author_id = p.id and c.helpful and c.status = 'published')::int as helpful_given,
       (select count(*) from public.posts t where t.author_id = p.id and t.type = 'trade' and t.status = 'published')::int as trades,
       (select count(*) from public.posts t where t.author_id = p.id and t.pnl_pct is not null and t.status = 'published')::int as closed,
       (select count(*) from public.posts t where t.author_id = p.id and t.pnl_pct > 0 and t.status = 'published')::int as wins,
       (select coalesce(avg(t.pnl_pct), 0) from public.posts t where t.author_id = p.id and t.pnl_pct is not null and t.status = 'published')::float as avg_return,
       (select coalesce(max(t.pnl_pct), 0) from public.posts t where t.author_id = p.id and t.pnl_pct is not null and t.status = 'published')::float as best
     from public.profiles p left join public.user_stats s on s.user_id = p.id
     where p.id = any($1::uuid[])`,
    [ids],
  );
  return rows.map((u) => ({
    id: u.id,
    handle: u.handle ?? "",
    displayName: u.display_name ?? u.handle ?? "",
    avatar: u.avatar_seed,
    bio: u.bio ?? "",
    xp: u.xp ?? 0,
    level: levelForXp(u.xp ?? 0),
    streak: u.streak ?? 0,
    plan: u.plan as PlanId,
    badges: [],
    followers: u.followers,
    following: u.following,
    joinedDaysAgo: Math.floor((Date.now() - new Date(u.created_at).getTime()) / 86_400_000),
    isSample: u.is_sample,
    stats: {
      tradesPosted: u.trades,
      winRate: u.closed ? Math.round((u.wins / u.closed) * 100) : 0,
      avgReturn: Math.round(u.avg_return * 10) / 10,
      bestTrade: Math.round(Math.max(0, u.best) * 10) / 10,
      predictionAccuracy: u.predictions_made ? Math.round((u.predictions_correct / u.predictions_made) * 100) : 0,
      helpfulGiven: u.helpful_given,
    },
  }));
}

async function loadViewer(c: Db, session: Session | null, postIds: string[]): Promise<FloorViewer> {
  if (!session) return guestViewer;
  const [role, reacts, votes, follows] = await Promise.all([
    c.query("select role from public.profiles where id = $1", [session.userId]),
    c.query("select target_id, kind from public.reactions where user_id = $1 and target_type = 'post' and target_id = any($2)", [session.userId, postIds]),
    c.query("select post_id, option_id::text from public.poll_votes where user_id = $1 and post_id = any($2)", [session.userId, postIds]),
    c.query("select followee_id from public.follows where follower_id = $1", [session.userId]),
  ]);
  return {
    userId: session.userId,
    isAdmin: role.rows[0]?.role === "admin",
    reactions: Object.fromEntries(reacts.rows.map((r) => [r.target_id, r.kind])),
    pollVotes: Object.fromEntries(votes.rows.map((r) => [r.post_id, r.option_id])),
    following: follows.rows.map((r) => r.followee_id),
  };
}

// ---------- the Floor feed ----------

export async function loadFloor(opts: { feed: FloorFeed; ticker?: string | null }): Promise<FloorData> {
  if (!hasDatabase()) {
    const f = await getFloor();
    let posts = filterFloor(f.posts, opts.feed, f.now, []);
    if (opts.ticker) posts = posts.filter((p) => p.ticker === opts.ticker);
    return { source: "mock", now: f.now, posts, users: f.users, weekly: f.weekly, monthly: f.monthly, bestLesson: bestLessonOfWeek(f.posts, f.now), viewer: guestViewer };
  }
  await connection();
  const session = await getSession();
  const now = Date.now();
  return as(session, async (c) => {
    const params: unknown[] = [floorFeed.window];
    let where = "where (p.status = 'published' or p.author_id = auth.uid())";
    if (opts.ticker) {
      params.push(opts.ticker);
      where += ` and p.ticker = $${params.length}`;
    }
    const { rows } = await c.query<PostRow>(`${POST_SELECT} ${where} order by p.created_at desc limit $1`, params);
    const closed = await c.query<{ author_id: string; exit_at: Date; pnl_pct: string }>(
      "select author_id, exit_at, pnl_pct from public.posts where status = 'published' and pnl_pct is not null and exit_at > now() - interval '30 days'",
    );
    const prices = await livePrices(rows);
    const all = rows.map((r) => mapPost(r, prices));
    const viewer = await loadViewer(c, session, all.map((p) => p.id));
    const authorIds = [...new Set([...all.map((p) => p.authorId), ...closed.rows.map((r) => r.author_id)])];
    const users = await loadUsers(c, authorIds);
    const closedTrades = closed.rows.map((r) => ({ authorId: r.author_id, exitDate: r.exit_at.toISOString(), pnlPct: Number(r.pnl_pct) }));
    return {
      source: "db",
      now,
      posts: filterFloor(all, opts.feed, now, viewer.following).slice(0, floorFeed.pageSize),
      users,
      weekly: leaderboardFromClosed(closedTrades, users, now, "weekly"),
      monthly: leaderboardFromClosed(closedTrades, users, now, "monthly"),
      bestLesson: bestLessonOfWeek(all, now),
      viewer,
    };
  });
}

// ---------- one post ----------

export interface PostPage {
  source: "db" | "mock";
  now: number;
  post: Post;
  users: UserProfile[];
  comments: Comment[];
  review: StoredReview | null;
  viewer: FloorViewer;
  /** AI reviews left this month, for the post's author; null for everyone else. */
  reviewsLeft: number | null;
}

interface CommentRow {
  id: string;
  post_id: string;
  author_id: string;
  parent_id: string | null;
  body: string;
  is_feedback: boolean;
  did_well: string | null;
  do_better: string | null;
  helpful: boolean;
  status: Comment["status"];
  created_at: Date;
}

const mapComment = (r: CommentRow): Comment => ({
  id: r.id,
  postId: r.post_id,
  authorId: r.author_id,
  parentId: r.parent_id,
  body: r.body,
  isFeedback: r.is_feedback,
  didWell: r.did_well,
  doBetter: r.do_better,
  helpful: r.helpful,
  createdAt: r.created_at.toISOString(),
  status: r.status,
});

function mockReview(postId: string): StoredReview | null {
  const world = getWorld(Date.now());
  const post = world.posts.find((p) => p.id === postId);
  const input = post?.debrief ? coachInputFor(world, post) : null;
  if (!post?.debrief || !input) return null;
  return {
    postId,
    review: { ...cannedCoachReview(input), ...post.debrief },
    model: "sample",
    promptVersion: coachPrompt.version,
    isCanned: true,
    visibility: "public",
    createdAt: post.createdAt,
  };
}

export async function loadPost(id: string): Promise<PostPage | null> {
  if (!hasDatabase()) {
    const f = await getFloor();
    const post = f.posts.find((p) => p.id === id);
    if (!post) return null;
    const world = getWorld(Date.now());
    return {
      source: "mock",
      now: f.now,
      post,
      users: f.users,
      comments: world.comments.filter((c) => c.postId === id),
      review: mockReview(id),
      viewer: guestViewer,
      reviewsLeft: null,
    };
  }
  await connection();
  const session = await getSession();
  return as(session, async (c) => {
    const { rows } = await c.query<PostRow>(`${POST_SELECT} where p.id = $1`, [id]);
    if (!rows[0]) return null;
    const post = mapPost(rows[0], await livePrices(rows));
    const comments = (await c.query<CommentRow>("select * from public.comments where post_id = $1 order by created_at", [id])).rows.map(mapComment);
    const reviewRow = (await c.query("select * from public.ai_reviews where post_id = $1", [id])).rows[0];
    const viewer = await loadViewer(c, session, [id]);
    const users = await loadUsers(c, [...new Set([post.authorId, ...comments.map((x) => x.authorId), ...(session ? [session.userId] : [])])]);
    const parsed = reviewRow ? coachReviewSchema.safeParse(reviewRow.payload) : null;
    let reviewsLeft: number | null = null;
    if (session && post.authorId === session.userId) {
      const d = new Date();
      const period = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString().slice(0, 10);
      const used = (await c.query("select count from public.ai_usage where user_id = $1 and feature = 'coach' and period = $2", [session.userId, period])).rows[0]?.count ?? 0;
      const plan = (await c.query<{ plan: PlanId }>("select public.effective_plan($1) as plan", [session.userId])).rows[0].plan;
      reviewsLeft = Math.max(0, plans[plan].limits.aiReviewsPerMonth - used);
    }
    return {
      source: "db",
      now: Date.now(),
      post,
      users,
      comments,
      review:
        reviewRow && parsed?.success
          ? {
              postId: id,
              review: parsed.data as StoredReview["review"],
              model: reviewRow.model,
              promptVersion: reviewRow.prompt_version,
              isCanned: reviewRow.is_canned,
              visibility: reviewRow.visibility,
              createdAt: reviewRow.created_at.toISOString(),
            }
          : null,
      viewer,
      reviewsLeft,
    };
  });
}

/** Comments only, for live refreshes on a post page. */
export async function loadComments(postId: string): Promise<{ comments: Comment[]; users: UserProfile[]; commentCount: number; reactions: Post["reactions"] } | null> {
  if (!hasDatabase()) return null;
  const session = await getSession();
  return as(session, async (c) => {
    const post = (await c.query("select comment_count, reaction_counts from public.posts where id = $1", [postId])).rows[0];
    if (!post) return null;
    const comments = (await c.query<CommentRow>("select * from public.comments where post_id = $1 order by created_at", [postId])).rows.map(mapComment);
    const users = await loadUsers(c, [...new Set(comments.map((x) => x.authorId))]);
    return { comments, users, commentCount: post.comment_count, reactions: post.reaction_counts };
  });
}

// ---------- public profiles ----------

export interface ProfilePage {
  source: "db" | "mock";
  now: number;
  user: UserProfile;
  posts: Post[];
  viewer: FloorViewer;
}

export async function loadProfile(handle: string): Promise<ProfilePage | null> {
  if (!hasDatabase()) {
    const f = await getFloor();
    const user = f.users.find((u) => u.handle === handle);
    if (!user) return null;
    return { source: "mock", now: f.now, user, posts: f.posts.filter((p) => p.authorId === user.id), viewer: guestViewer };
  }
  await connection();
  const session = await getSession();
  return as(session, async (c) => {
    const found = (await c.query("select id from public.profiles where handle = $1", [handle])).rows[0];
    if (!found) return null;
    const [user] = await loadUsers(c, [found.id]);
    const { rows } = await c.query<PostRow>(
      `${POST_SELECT} where p.author_id = $1 and (p.status = 'published' or p.author_id = auth.uid()) order by p.created_at desc limit 50`,
      [found.id],
    );
    const prices = await livePrices(rows);
    const posts = rows.map((r) => mapPost(r, prices));
    const viewer = await loadViewer(c, session, posts.map((p) => p.id));
    return { source: "db", now: Date.now(), user, posts, viewer };
  });
}

// ---------- moderation queue (admins only; the caller checks the role) ----------

export interface QueueItem {
  targetType: "post" | "comment";
  id: string;
  postId: string;
  status: string;
  text: string;
  author: { id: string; handle: string | null; createdAt: string };
  moderation: { reasons?: string[]; note?: string; source?: string; action?: string };
  reports: { reason: string; note: string | null; count: number }[];
  createdAt: string;
}

export async function loadModerationQueue(): Promise<{ items: QueueItem[]; log: { id: number; targetType: string; targetId: string; action: string; source: string; note: string | null; actor: string | null; at: string }[] }> {
  return asService(async (c) => {
    const posts = await c.query(
      `select 'post' as target_type, p.id, p.id as post_id, p.status, concat_ws(E'\\n', p.title, p.thesis, p.outcome, p.body) as text,
         p.moderation, p.created_at, pr.id as author_id, pr.handle, pr.created_at as author_created
       from public.posts p join public.profiles pr on pr.id = p.author_id
       where p.status in ('review', 'blocked')
          or exists (select 1 from public.reports r where r.target_type = 'post' and r.target_id = p.id and r.status = 'open')
       order by p.created_at desc limit 100`,
    );
    const comments = await c.query(
      `select 'comment' as target_type, cm.id, cm.post_id, cm.status, concat_ws(E'\\n', cm.body, cm.did_well, cm.do_better) as text,
         cm.moderation, cm.created_at, pr.id as author_id, pr.handle, pr.created_at as author_created
       from public.comments cm join public.profiles pr on pr.id = cm.author_id
       where cm.status in ('review', 'blocked')
          or exists (select 1 from public.reports r where r.target_type = 'comment' and r.target_id = cm.id and r.status = 'open')
       order by cm.created_at desc limit 100`,
    );
    const reports = await c.query(
      "select target_type, target_id, reason, max(note) as note, count(*)::int as count from public.reports where status = 'open' group by target_type, target_id, reason",
    );
    const byTarget = new Map<string, QueueItem["reports"]>();
    for (const r of reports.rows) {
      const key = `${r.target_type}:${r.target_id}`;
      byTarget.set(key, [...(byTarget.get(key) ?? []), { reason: r.reason, note: r.note, count: r.count }]);
    }
    const items: QueueItem[] = [...posts.rows, ...comments.rows]
      .map((r) => ({
        targetType: r.target_type,
        id: r.id,
        postId: r.post_id,
        status: r.status,
        text: r.text ?? "",
        author: { id: r.author_id, handle: r.handle, createdAt: r.author_created.toISOString() },
        moderation: r.moderation ?? {},
        reports: byTarget.get(`${r.target_type}:${r.id}`) ?? [],
        createdAt: r.created_at.toISOString(),
      }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const log = await c.query(
      `select m.id, m.target_type, m.target_id, m.action, m.source, m.note, pr.handle, m.created_at
       from public.moderation_actions m left join public.profiles pr on pr.id = m.actor_id
       order by m.created_at desc limit 50`,
    );
    return {
      items,
      log: log.rows.map((r) => ({ id: Number(r.id), targetType: r.target_type, targetId: r.target_id, action: r.action, source: r.source, note: r.note, actor: r.handle, at: r.created_at.toISOString() })),
    };
  });
}

export async function viewerIsAdmin(session: Session | null): Promise<boolean> {
  if (!session || !hasDatabase()) return false;
  return asUser(claimsFor(session), async (c) => (await c.query("select role from public.profiles where id = $1", [session.userId])).rows[0]?.role === "admin");
}

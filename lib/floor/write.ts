import "server-only";
import { aiLimits } from "@/config/ai";
import { sectorEtfs } from "@/config/impact";
import { plans, type PlanId } from "@/config/plans";
import { floorLimits, newAccount } from "@/config/social";
import { levelForXp, xpAwards } from "@/config/xp";
import { reviewTrade } from "@/lib/ai/coach";
import { buildCoachInput } from "@/lib/ai/coach-input";
import { moderate } from "@/lib/ai/moderation";
import { claimsFor, type Session } from "@/lib/auth/session";
import { asService, asUser, type Db } from "@/lib/db";
import { hasLink, type ModerationDecision } from "@/lib/moderation/heuristics";
import { marketData } from "@/lib/providers";
import { outsideRange, tradePnl } from "@/lib/social/trade";
import { rateLimit } from "@/lib/rate-limit";
import type { Candle, CoachReview } from "@/lib/types";
import type { CreatePostInput, FloorAction } from "./schema";

export class FloorError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export type FloorResult =
  | { ok: true }
  | { ok: true; postId: string; status: string; message: string }
  | { ok: true; commentId: string; status: string; message: string }
  | { ok: true; review: CoachReview; isCanned: boolean; remaining: number; visibility: "private" | "public" };

interface Author {
  id: string;
  handle: string | null;
  plan: PlanId;
  ageDays: number;
  level: number;
}

async function author(c: Db, userId: string): Promise<Author> {
  const r = (
    await c.query(
      `select p.id, p.handle, public.effective_plan(p.id) as plan, extract(epoch from now() - p.created_at) / 86400 as age_days, coalesce(s.xp, 0) as xp
       from public.profiles p left join public.user_stats s on s.user_id = p.id where p.id = $1`,
      [userId],
    )
  ).rows[0];
  if (!r) throw new FloorError("Your account wasn't found. Sign in again.", 401);
  return { id: r.id, handle: r.handle, plan: r.plan, ageDays: Number(r.age_days), level: levelForXp(r.xp) };
}

function limit(key: string, n: number, windowMs: number, message: string) {
  if (!rateLimit(key, n, windowMs).ok) throw new FloorError(message, 429);
}

function checkLinks(a: Author, text: string) {
  if (hasLink(text) && a.ageDays < newAccount.linkBlockDays && a.level < newAccount.linkUnlockLevel) {
    throw new FloorError(`New accounts can post links after ${newAccount.linkBlockDays} days or at level ${newAccount.linkUnlockLevel}. Remove the link to post now.`);
  }
}

async function recentTexts(c: Db, userId: string): Promise<string[]> {
  const { rows } = await c.query(
    `select concat_ws(' ', title, thesis, outcome, body) as t from public.posts where author_id = $1 and created_at > now() - interval '1 day'
     union all select concat_ws(' ', body, did_well, do_better) from public.comments where author_id = $1 and created_at > now() - interval '1 day'`,
    [userId],
  );
  return rows.map((r) => r.t as string);
}

const statusFor = (d: ModerationDecision) => (d.action === "allow" ? "published" : d.action === "review" ? "review" : "blocked");

const moderationMessage = {
  published: "Posted.",
  review: "Thanks. A moderator will look at this before it goes live.",
  blocked: "This breaks the Floor's rules, so it wasn't posted. Pump-and-dump promotion, signal selling and spam aren't allowed.",
} as const;

async function logModeration(c: Db, targetType: "post" | "comment", targetId: string, d: ModerationDecision) {
  if (d.action === "allow") return;
  await c.query(
    "insert into public.moderation_actions (target_type, target_id, action, source, reasons, note, model) values ($1, $2, $3, $4, $5, $6, $7)",
    [targetType, targetId, d.action, d.source, d.reasons, d.note, d.model ?? null],
  );
}

async function awardXp(c: Db, userId: string, xp: number) {
  const r = await c.query("update public.user_stats set xp = greatest(0, xp + $2), updated_at = now() where user_id = $1 returning xp", [userId, xp]);
  if (r.rows[0]) await c.query("update public.user_stats set level = $2 where user_id = $1", [userId, levelForXp(r.rows[0].xp)]);
}

// ---------- trade tickets ----------

const dayOf = (c: Candle) => new Date(c.t * 1000).toISOString().slice(0, 10);

async function priceTrade(input: Extract<CreatePostInput, { type: "trade" }>) {
  const today = new Date().toISOString().slice(0, 10);
  if (input.entryDate > today || (input.exitDate && input.exitDate > today)) throw new FloorError("Dates can't be in the future.");
  const candles = await marketData().getCandles(input.symbol, "1Y");
  if (!candles.length) throw new FloorError(`We don't have prices for ${input.symbol}.`);
  const find = (d: string) => candles.find((c) => dayOf(c) === d);
  const entryCandle = find(input.entryDate);
  if (!entryCandle) throw new FloorError(`Markets were closed on ${input.entryDate}, or it's outside our price history. Use the day you traded.`);
  const exitCandle = input.exitDate ? find(input.exitDate) : undefined;
  if (input.exitDate && !exitCandle) throw new FloorError(`Markets were closed on ${input.exitDate}. Use the day you closed the trade.`);
  // Options are priced off the underlying, so only share prices can be checked against the day's range.
  const checkable = input.instrument === "shares";
  const flagged = checkable && (outsideRange(input.entryPrice, entryCandle) || (exitCandle !== undefined && outsideRange(input.exitPrice!, exitCandle)));
  const pnl = input.exitPrice != null ? tradePnl(input.direction, input.instrument, input.entryPrice, input.exitPrice) : null;
  return { flagged, pnl, entryAt: new Date(entryCandle.t * 1000), exitAt: exitCandle ? new Date(exitCandle.t * 1000) : null };
}

function postText(p: CreatePostInput): string {
  if (p.type === "trade") return [p.thesis, p.outcome].filter(Boolean).join("\n");
  if (p.type === "poll") return [p.question, p.body, ...p.options].join("\n");
  return [p.title, p.body].join("\n");
}

async function createPost(session: Session, input: CreatePostInput): Promise<FloorResult> {
  const a = await asService((c) => author(c, session.userId));
  if (!a.handle) throw new FloorError("Pick a handle first. Finish setup on your profile.", 403);
  const isNew = a.ageDays < floorLimits.newAccountDays;
  limit(`post:${a.id}`, isNew ? floorLimits.newAccountPostsPerHour : floorLimits.postsPerHour, 3_600_000, isNew ? "New accounts can post a few times an hour. Try again later." : "That's a lot of posts for one hour. Try again later.");
  const text = postText(input);
  checkLinks(a, text);

  const symbol = input.symbol ?? null;
  const ticker = symbol ? (await asService((c) => c.query("select symbol, market_cap from public.tickers where symbol = $1", [symbol]))).rows[0] : null;
  if (symbol && !ticker) throw new FloorError(`${symbol} isn't a ticker we track.`);
  const priced = input.type === "trade" ? await priceTrade(input) : null;

  const decision = await moderate(text, {
    tickerMarketCap: ticker?.market_cap != null ? Number(ticker.market_cap) : null,
    accountAgeDays: a.ageDays,
    level: a.level,
    recentTexts: await asService((c) => recentTexts(c, a.id)),
    newAccountDays: floorLimits.newAccountDays,
  });
  const status = statusFor(decision);
  const moderation = { action: decision.action, reasons: decision.reasons, note: decision.note, source: decision.source };

  const postId = await asService(async (c) => {
    let row;
    if (input.type === "trade") {
      row = await c.query(
        `insert into public.posts (author_id, type, ticker, thesis, outcome, direction, instrument, option_strike, option_expiry, option_right,
           entry_at, entry_price, exit_at, exit_price, size_pct, pnl_pct, outside_range, emotion_tag, status, moderation)
         values ($1, 'trade', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19) returning id`,
        [
          a.id, input.symbol, input.thesis, input.outcome ?? null, input.direction, input.instrument,
          input.option?.strike ?? null, input.option?.expiry ?? null, input.option?.right ?? null,
          priced!.entryAt, input.entryPrice, priced!.exitAt, input.exitPrice ?? null, input.sizePct ?? null, priced!.pnl,
          priced!.flagged, input.emotion, status, moderation,
        ],
      );
    } else if (input.type === "poll") {
      row = await c.query(
        "insert into public.posts (author_id, type, ticker, title, body, status, moderation) values ($1, 'poll', $2, $3, $4, $5, $6) returning id",
        [a.id, symbol, input.question, input.body, status, moderation],
      );
      for (const [i, label] of input.options.entries()) {
        await c.query("insert into public.poll_options (post_id, position, label) values ($1, $2, $3)", [row.rows[0].id, i, label]);
      }
    } else {
      row = await c.query(
        "insert into public.posts (author_id, type, ticker, title, body, status, moderation) values ($1, $2, $3, $4, $5, $6, $7) returning id",
        [a.id, input.type, symbol, input.title, input.body, status, moderation],
      );
    }
    const id = row.rows[0].id as string;
    await logModeration(c, "post", id, decision);
    if (status === "published") {
      if (input.type === "trade") await awardXp(c, a.id, xpAwards.tradeWithThesis);
      if (input.type === "lesson") await awardXp(c, a.id, xpAwards.lessonPost);
    }
    return id;
  });
  return { ok: true, postId, status, message: moderationMessage[status] };
}

// ---------- comments ----------

async function comment(session: Session, action: Extract<FloorAction, { type: "comment" }>): Promise<FloorResult> {
  const a = await asService((c) => author(c, session.userId));
  if (!a.handle) throw new FloorError("Pick a handle first. Finish setup on your profile.", 403);
  limit(`comment:${a.id}`, floorLimits.commentsPerMinute, 60_000, "You're commenting fast. Give it a minute.");
  const feedback = action.feedback && (action.feedback.didWell || action.feedback.doBetter) ? action.feedback : null;
  if (!action.body && !feedback) throw new FloorError("Write a comment first.");

  // The post must be visible to this user (RLS), and feedback only goes on someone else's trade.
  const post = await asUser(claimsFor(session), async (c) => (await c.query("select id, type, author_id, status from public.posts where id = $1", [action.postId])).rows[0]);
  if (!post || post.status !== "published") throw new FloorError("That post isn't available.", 404);
  if (feedback && (post.type !== "trade" || post.author_id === a.id)) throw new FloorError("Feedback is for other people's trades.");

  const text = [action.body, feedback?.didWell, feedback?.doBetter].filter(Boolean).join("\n");
  checkLinks(a, text);
  const decision = await moderate(text, {
    tickerMarketCap: null,
    accountAgeDays: a.ageDays,
    level: a.level,
    recentTexts: await asService((c) => recentTexts(c, a.id)),
    newAccountDays: floorLimits.newAccountDays,
  });
  const status = statusFor(decision);
  const commentId = await asService(async (c) => {
    const r = await c.query(
      `insert into public.comments (post_id, author_id, parent_id, body, is_feedback, did_well, do_better, status, moderation)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning id`,
      [action.postId, a.id, action.parentId ?? null, action.body, Boolean(feedback), feedback?.didWell ?? null, feedback?.doBetter ?? null, status, { action: decision.action, reasons: decision.reasons, note: decision.note, source: decision.source }],
    );
    await logModeration(c, "comment", r.rows[0].id, decision);
    return r.rows[0].id as string;
  });
  return { ok: true, commentId, status, message: moderationMessage[status] };
}

async function markHelpful(session: Session, commentId: string, helpful: boolean): Promise<FloorResult> {
  await asService(async (c) => {
    const r = (
      await c.query(
        "select cm.author_id, cm.helpful, cm.is_feedback, p.author_id as post_author from public.comments cm join public.posts p on p.id = cm.post_id where cm.id = $1 and cm.status = 'published'",
        [commentId],
      )
    ).rows[0];
    if (!r) throw new FloorError("That comment isn't available.", 404);
    if (r.post_author !== session.userId) throw new FloorError("Only the trade's author can mark feedback helpful.", 403);
    if (!r.is_feedback) throw new FloorError("Only feedback comments can be marked helpful.");
    if (r.helpful === helpful) return;
    await c.query("update public.comments set helpful = $2 where id = $1", [commentId, helpful]);
    // Reputation XP for the commenter, once per comment.
    if (helpful) await awardXp(c, r.author_id, xpAwards.helpfulFeedbackReceived);
    else await awardXp(c, r.author_id, -xpAwards.helpfulFeedbackReceived);
  });
  return { ok: true };
}

// ---------- reports ----------

const autoHoldReports = 3;

async function report(session: Session, action: Extract<FloorAction, { type: "report" }>): Promise<FloorResult> {
  limit(`report:${session.userId}`, floorLimits.reportsPerHour, 3_600_000, "You've sent a lot of reports this hour. Thanks; we'll get to them.");
  await asUser(claimsFor(session), (c) =>
    c.query(
      "insert into public.reports (reporter_id, target_type, target_id, reason, note) values ($1, $2, $3, $4, $5) on conflict (reporter_id, target_type, target_id) do nothing",
      [session.userId, action.targetType, action.targetId, action.reason, action.note ?? null],
    ),
  );
  // Several independent reports hold the item for review until a moderator decides.
  await asService(async (c) => {
    const n = (await c.query("select count(*)::int as n from public.reports where target_type = $1 and target_id = $2 and status = 'open'", [action.targetType, action.targetId])).rows[0].n;
    if (n < autoHoldReports) return;
    const table = action.targetType === "post" ? "public.posts" : "public.comments";
    const r = await c.query(`update ${table} set status = 'review' where id = $1 and status = 'published' returning id`, [action.targetId]);
    if (r.rowCount) {
      await c.query("insert into public.moderation_actions (target_type, target_id, action, source, note) values ($1, $2, 'review', 'reports', $3)", [action.targetType, action.targetId, `${n} open reports`]);
    }
  });
  return { ok: true };
}

// ---------- AI Coach ----------

function monthStart(): string {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString().slice(0, 10);
}

async function requestReview(session: Session, postId: string): Promise<FloorResult> {
  limit(`ai:${session.userId}`, floorLimits.aiReviewsPerMinute, 60_000, "One review at a time, please. Try again in a minute.");
  const a = await asService((c) => author(c, session.userId));
  const allowance = plans[a.plan].limits.aiReviewsPerMonth;
  const period = monthStart();
  const used = await asService(async (c) => (await c.query("select count from public.ai_usage where user_id = $1 and feature = 'coach' and period = $2", [a.id, period])).rows[0]?.count ?? 0);
  if (used >= allowance) {
    throw new FloorError(`You've used all ${allowance} ${plans[a.plan].name} reviews this month. Upgrade for more, or wait until the 1st.`, 402);
  }

  const post = (await asService((c) => c.query("select * from public.posts where id = $1", [postId]))).rows[0];
  if (!post || post.author_id !== a.id) throw new FloorError("You can only request a review of your own trade.", 403);
  if (post.type !== "trade") throw new FloorError("The AI Coach reviews trade tickets.");
  if (post.status !== "published") throw new FloorError("This post is waiting on moderation.");

  const md = marketData();
  const symbol: string = post.ticker;
  const [profile, candles, spy, earnings] = await Promise.all([md.getProfile(symbol), md.getCandles(symbol, "1Y"), md.getCandles("SPY", "1Y"), md.getEarningsDate(symbol)]);
  const etf = profile ? (sectorEtfs[profile.sector] ?? "") : "";
  const sectorCandles = etf && etf !== symbol ? await md.getCandles(etf, "1Y") : [];
  const events = (
    await asService((c) =>
      c.query(
        "select e.id, e.title, e.occurred_at, coalesce(t.first_move_pct, 0) as move from public.events e join public.event_tickers t on t.event_id = e.id where t.symbol = $1 order by e.occurred_at",
        [symbol],
      ),
    )
  ).rows.map((r) => ({ id: r.id, title: r.title, occurredAt: r.occurred_at.toISOString(), movePct: Number(r.move) }));
  const live = (await md.getQuotes([symbol]))[0]?.price ?? Number(post.entry_price);
  const open = post.exit_at === null;
  const entry = Number(post.entry_price);
  const input = buildCoachInput({
    symbol,
    name: profile?.name ?? symbol,
    trade: {
      symbol,
      direction: post.direction,
      instrument: post.instrument,
      option: post.option_strike ? { strike: Number(post.option_strike), expiry: new Date(post.option_expiry).toISOString(), right: post.option_right } : null,
      entryDate: post.entry_at.toISOString(),
      entryPrice: entry,
      exitDate: post.exit_at?.toISOString() ?? null,
      exitPrice: post.exit_price === null ? null : Number(post.exit_price),
      sizePct: post.size_pct === null ? null : Number(post.size_pct),
      pnlPct: open ? tradePnl(post.direction, post.instrument, entry, live) : Number(post.pnl_pct),
      open,
      outsideRange: post.outside_range,
      emotion: post.emotion_tag,
    },
    thesis: post.thesis,
    outcome: post.outcome,
    candles,
    spyCandles: spy,
    sectorEtf: sectorCandles.length ? etf : "",
    sectorCandles,
    events,
    earningsDate: earnings,
    now: Date.now(),
    maxCandles: aiLimits.coachMaxCandles,
    maxEvents: aiLimits.coachMaxEvents,
  });

  const result = await reviewTrade(input);
  const visibility = await asService(async (c) => {
    const r = await c.query(
      `insert into public.ai_reviews (post_id, user_id, verdict, payload, model, prompt_version, is_canned)
       values ($1, $2, $3, $4, $5, $6, $7)
       on conflict (post_id) do update set verdict = excluded.verdict, payload = excluded.payload, model = excluded.model,
         prompt_version = excluded.prompt_version, is_canned = excluded.is_canned, created_at = now()
       returning visibility`,
      [postId, a.id, result.review.verdict, result.review, result.model, result.promptVersion, result.isCanned],
    );
    await c.query(
      `insert into public.ai_usage (user_id, feature, period, count) values ($1, 'coach', $2, 1)
       on conflict (user_id, feature, period) do update set count = public.ai_usage.count + 1`,
      [a.id, period],
    );
    return r.rows[0].visibility as "private" | "public";
  });
  return { ok: true, review: result.review, isCanned: result.isCanned, remaining: Math.max(0, allowance - used - 1), visibility };
}

// ---------- dispatcher ----------

export async function applyFloorAction(session: Session, action: FloorAction): Promise<FloorResult> {
  const claims = claimsFor(session);
  switch (action.type) {
    case "createPost":
      return createPost(session, action.post);
    case "deletePost": {
      const r = await asUser(claims, (c) => c.query("delete from public.posts where id = $1 and author_id = $2", [action.postId, session.userId]));
      if (!r.rowCount) throw new FloorError("You can only delete your own posts.", 403);
      return { ok: true };
    }
    case "comment":
      return comment(session, action);
    case "deleteComment": {
      const r = await asUser(claims, (c) => c.query("delete from public.comments where id = $1 and author_id = $2", [action.commentId, session.userId]));
      if (!r.rowCount) throw new FloorError("You can only delete your own comments.", 403);
      return { ok: true };
    }
    case "markHelpful":
      return markHelpful(session, action.commentId, action.helpful);
    case "react":
      limit(`react:${session.userId}`, floorLimits.reactionsPerMinute, 60_000, "Easy on the reactions. Try again in a minute.");
      await asUser(claims, async (c) => {
        const visible = (await c.query("select 1 from public.posts where id = $1 and status = 'published'", [action.postId])).rowCount;
        if (!visible) throw new FloorError("That post isn't available.", 404);
        if (action.kind === null) {
          await c.query("delete from public.reactions where user_id = $1 and target_type = 'post' and target_id = $2", [session.userId, action.postId]);
        } else {
          await c.query(
            `insert into public.reactions (user_id, target_type, target_id, kind) values ($1, 'post', $2, $3)
             on conflict (user_id, target_type, target_id) do update set kind = excluded.kind`,
            [session.userId, action.postId, action.kind],
          );
        }
      });
      return { ok: true };
    case "pollVote":
      try {
        await asUser(claims, (c) => c.query("insert into public.poll_votes (user_id, post_id, option_id) values ($1, $2, $3)", [session.userId, action.postId, action.optionId]));
      } catch (e) {
        if ((e as { code?: string }).code === "23505") throw new FloorError("You've already voted on this poll.", 409);
        throw e;
      }
      return { ok: true };
    case "follow":
      if (action.userId === session.userId) throw new FloorError("You can't follow yourself.");
      await asUser(claims, (c) =>
        action.follow
          ? c.query("insert into public.follows (follower_id, followee_id) values ($1, $2) on conflict do nothing", [session.userId, action.userId])
          : c.query("delete from public.follows where follower_id = $1 and followee_id = $2", [session.userId, action.userId]),
      );
      return { ok: true };
    case "report":
      return report(session, action);
    case "requestReview":
      return requestReview(session, action.postId);
    case "reviewVisibility": {
      const r = await asService((c) => c.query("update public.ai_reviews set visibility = $3 where post_id = $1 and user_id = $2", [action.postId, session.userId, action.visibility]));
      if (!r.rowCount) throw new FloorError("Request a review first.", 404);
      return { ok: true };
    }
  }
}

// ---------- moderators ----------

export async function applyModerationDecision(
  session: Session,
  d: { targetType: "post" | "comment"; targetId: string; action: "restore" | "remove" | "dismiss"; note?: string | null },
) {
  await asService(async (c) => {
    const role = (await c.query("select role from public.profiles where id = $1", [session.userId])).rows[0]?.role;
    if (role !== "admin") throw new FloorError("Moderators only.", 403);
    const table = d.targetType === "post" ? "public.posts" : "public.comments";
    if (d.action !== "dismiss") {
      const r = await c.query(`update ${table} set status = $2 where id = $1 returning id`, [d.targetId, d.action === "restore" ? "published" : "removed"]);
      if (!r.rowCount) throw new FloorError("That item no longer exists.", 404);
    }
    await c.query(
      "update public.reports set status = $3, resolved_by = $4, resolved_at = now() where target_type = $1 and target_id = $2 and status = 'open'",
      [d.targetType, d.targetId, d.action === "dismiss" ? "dismissed" : "resolved", session.userId],
    );
    await c.query("insert into public.moderation_actions (target_type, target_id, action, source, actor_id, note) values ($1, $2, $3, 'admin', $4, $5)", [
      d.targetType,
      d.targetId,
      d.action,
      session.userId,
      d.note ?? null,
    ]);
    await c.query("insert into public.audit_log (actor_id, action, target_type, target_id, details) values ($1, $2, $3, $4, $5)", [
      session.userId,
      `moderation.${d.action}`,
      d.targetType,
      d.targetId,
      { note: d.note ?? null },
    ]);
  });
}

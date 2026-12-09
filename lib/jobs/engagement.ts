import "server-only";
import { plans, type PlanId } from "@/config/plans";
import { levelForXp, xpAwards } from "@/config/xp";
import { asService, type Db } from "@/lib/db";
import { computeStreak, resolveHigher } from "@/lib/engagement/streak";
import { addDays, exchangeDate, sessionClose } from "@/lib/market/calendar";
import { localDate, safeZone } from "@/lib/notifications/policy";
import { marketData } from "@/lib/providers";
import { leaderboardFromClosed } from "@/lib/social/stats";
import type { UserProfile } from "@/lib/types";

/** Award XP once per (user, reason, ref). Returns true when it was new. */
export async function awardOnce(c: Db, userId: string, reason: string, ref: string, xp: number): Promise<boolean> {
  const r = await c.query("insert into public.xp_ledger (user_id, reason, ref, xp) values ($1, $2, $3, $4) on conflict do nothing", [userId, reason, ref, xp]);
  if (!r.rowCount) return false;
  const s = await c.query<{ xp: number }>("update public.user_stats set xp = greatest(0, xp + $2), updated_at = now() where user_id = $1 returning xp", [userId, xp]);
  if (s.rows[0]) await c.query("update public.user_stats set level = $2 where user_id = $1", [userId, levelForXp(s.rows[0].xp)]);
  return true;
}

/** Record that a day counts toward the user's streak (their local date). */
export async function markActive(c: Db, userId: string, kind: "briefing" | "vote", nowMs = Date.now()) {
  const tz = (await c.query<{ timezone: string }>("select timezone from public.notification_prefs where user_id = $1", [userId])).rows[0]?.timezone ?? "America/New_York";
  await c.query(
    `insert into public.activity_days (user_id, day, kinds) values ($1, $2, array[$3])
     on conflict (user_id, day) do update set kinds = (select array(select distinct unnest(public.activity_days.kinds || excluded.kinds)))`,
    [userId, localDate(nowMs, safeZone(tz)), kind],
  );
}

/** Resolve predictions whose date has closed, from daily bars, and pay XP for correct calls. */
export async function runPredictions(nowMs = Date.now()) {
  const md = marketData();
  const open = await asService(async (c) =>
    (
      await c.query<{ id: string; symbol: string; resolves_at: Date; ref_date: string | null; occurred_at: Date }>(
        `select p.id, p.symbol, p.resolves_at, to_char(p.ref_date, 'YYYY-MM-DD') as ref_date, e.occurred_at
           from public.predictions p join public.events e on e.id = p.event_id
          where p.outcome is null and p.resolves_at <= $1 and e.is_sample = $2`,
        [new Date(nowMs), md.isMock],
      )
    ).rows,
  );
  let resolved = 0;
  let correct = 0;
  const waiting: string[] = [];
  for (const p of open) {
    const refDate = p.ref_date ?? exchangeDate(p.occurred_at.getTime());
    const resolveDate = exchangeDate(p.resolves_at.getTime());
    const bars = await md.getDailyBars(p.symbol, addDays(refDate, -10), resolveDate);
    const ref = bars.filter((b) => b.date <= refDate).at(-1);
    const end = bars.filter((b) => b.date <= resolveDate).at(-1);
    if (!ref || !end || end.date <= ref.date || sessionClose(end.date) > nowMs) {
      waiting.push(p.id);
      continue;
    }
    const outcome = resolveHigher(ref.c, end.c);
    await asService(async (c) => {
      const u = await c.query(
        "update public.predictions set outcome = $2, ref_date = $3, ref_price = $4, resolve_price = $5, resolved_at = now() where id = $1 and outcome is null",
        [p.id, outcome, ref.date, ref.c, end.c],
      );
      if (!u.rowCount) return;
      resolved++;
      const voters = await c.query<{ user_id: string }>("select user_id from public.prediction_votes where prediction_id = $1 and vote = $2", [p.id, outcome]);
      for (const v of voters.rows) if (await awardOnce(c, v.user_id, "correct_prediction", p.id, xpAwards.correctPrediction)) correct++;
    });
  }
  return { provider: md.id, open: open.length, resolved, xpAwards: correct, waiting: waiting.length };
}

/** Nightly: vote XP and activity, accuracy, streaks, levels and leaderboard snapshots. */
export async function runStats(nowMs = Date.now()) {
  return asService(async (c) => {
    // Votes: XP once per vote and the day counts toward the streak.
    const votes = await c.query<{ user_id: string; prediction_id: string; created_at: Date; timezone: string }>(
      `select v.user_id, v.prediction_id, v.created_at, coalesce(np.timezone, 'America/New_York') as timezone
         from public.prediction_votes v left join public.notification_prefs np on np.user_id = v.user_id
        where not exists (select 1 from public.xp_ledger x where x.user_id = v.user_id and x.reason = 'vote' and x.ref = v.prediction_id)`,
    );
    for (const v of votes.rows) {
      await awardOnce(c, v.user_id, "vote", v.prediction_id, xpAwards.vote);
      await c.query(
        `insert into public.activity_days (user_id, day, kinds) values ($1, $2, array['vote'])
         on conflict (user_id, day) do update set kinds = (select array(select distinct unnest(public.activity_days.kinds || excluded.kinds)))`,
        [v.user_id, localDate(v.created_at.getTime(), safeZone(v.timezone))],
      );
    }

    // Accuracy.
    await c.query(
      `update public.user_stats s set predictions_made = x.made, predictions_correct = x.correct, updated_at = now()
         from (select v.user_id, count(*)::int as made, count(*) filter (where p.outcome = v.vote)::int as correct
                 from public.prediction_votes v join public.predictions p on p.id = v.prediction_id
                where p.outcome is not null group by v.user_id) x
        where s.user_id = x.user_id`,
    );

    // Streaks with plan freezes, and levels from XP.
    const users = await c.query<{ user_id: string; xp: number; plan: PlanId; timezone: string; days: string[] | null }>(
      `select s.user_id, s.xp, public.effective_plan(s.user_id) as plan, coalesce(np.timezone, 'America/New_York') as timezone,
              (select array_agg(to_char(d.day, 'YYYY-MM-DD')) from public.activity_days d where d.user_id = s.user_id and d.day > current_date - 400) as days
         from public.user_stats s left join public.notification_prefs np on np.user_id = s.user_id`,
    );
    for (const u of users.rows) {
      const today = localDate(nowMs, safeZone(u.timezone));
      const freezes = plans[u.plan]?.limits.streakFreezesPerMonth ?? 0;
      const { streak, freezesUsedThisMonth } = computeStreak(u.days ?? [], today, freezes);
      await c.query(
        `update public.user_stats set streak = $2, best_streak = greatest(best_streak, $2), level = $3, freezes_used_month = $4, freezes_used = $5,
                last_streak_day = $6, updated_at = now() where user_id = $1`,
        [u.user_id, streak, levelForXp(u.xp), today.slice(0, 7), freezesUsedThisMonth, streak > 0 ? today : null],
      );
    }

    // Leaderboard snapshots from self-reported closed trades.
    const closed = await c.query<{ author_id: string; exit_at: Date; pnl_pct: string }>(
      "select author_id, exit_at, pnl_pct from public.posts where status = 'published' and pnl_pct is not null and exit_at > now() - interval '31 days'",
    );
    const authors = await c.query<{ id: string; handle: string; display_name: string | null; avatar_seed: number }>(
      "select id, handle, display_name, avatar_seed from public.profiles where id = any($1::uuid[])",
      [[...new Set(closed.rows.map((r) => r.author_id))]],
    );
    const stubUsers = authors.rows.map((a) => ({ id: a.id, handle: a.handle, displayName: a.display_name ?? a.handle, avatar: a.avatar_seed }) as unknown as UserProfile);
    const trades = closed.rows.map((r) => ({ authorId: r.author_id, exitDate: r.exit_at.toISOString(), pnlPct: Number(r.pnl_pct) }));
    const today = exchangeDate(nowMs);
    for (const period of ["weekly", "monthly"] as const) {
      const rows = leaderboardFromClosed(trades, stubUsers, nowMs, period).map((r) => ({ rank: r.rank, userId: r.user.id, handle: r.user.handle, score: r.score, closedTrades: r.closedTrades, avgReturn: r.avgReturn, worstLoss: r.worstLoss }));
      await c.query(
        `insert into public.leaderboard_snapshots (period, period_start, rows) values ($1, $2, $3)
         on conflict (period, period_start) do update set rows = excluded.rows, computed_at = now()`,
        [period, today, JSON.stringify(rows)],
      );
    }
    return { voteAwards: votes.rowCount, users: users.rowCount, closedTrades: trades.length };
  });
}

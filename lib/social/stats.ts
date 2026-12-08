import { leaderboard as lbConfig } from "@/config/social";
import type { LeaderboardRow, Post, UserProfile } from "@/lib/types";
import { MS } from "@/lib/utils/time";

/**
 * Trade stats, leaderboards and "Best lesson of the week", computed from posts. Shared by the mock
 * world and the database path so both rank the same way (BUILD_PROMPT 6.4, 7).
 */

const round1 = (n: number) => Math.round(n * 10) / 10;

export function closedTrades(posts: Post[]): Post[] {
  return posts.filter((p) => p.trade && !p.trade.open && p.status === "published");
}

export function tradeStats(posts: Post[]): Pick<UserProfile["stats"], "tradesPosted" | "winRate" | "avgReturn" | "bestTrade"> {
  const trades = posts.filter((p) => p.trade && p.status === "published");
  const closed = closedTrades(trades);
  const pnls = closed.map((p) => p.trade!.pnlPct);
  const wins = pnls.filter((x) => x > 0).length;
  return {
    tradesPosted: trades.length,
    winRate: closed.length ? Math.round((wins / closed.length) * 100) : 0,
    avgReturn: closed.length ? round1(pnls.reduce((s, x) => s + x, 0) / closed.length) : 0,
    bestTrade: pnls.length ? round1(Math.max(0, ...pnls)) : 0,
  };
}

export type LeaderboardPeriod = "weekly" | "monthly";

export const periodDays: Record<LeaderboardPeriod, number> = { weekly: 7, monthly: 30 };

/** Risk-aware score: average return per closed trade minus a penalty for the largest single loss. */
export function leaderboardScore(pnls: number[]): { avgReturn: number; worstLoss: number; score: number } {
  const avgReturn = pnls.reduce((s, x) => s + x, 0) / pnls.length;
  const worstLoss = Math.min(0, ...pnls);
  return {
    avgReturn: round1(avgReturn),
    worstLoss: round1(worstLoss),
    score: round1(avgReturn - lbConfig.lossPenalty * Math.abs(worstLoss)),
  };
}

export interface ClosedTrade {
  authorId: string;
  exitDate: string;
  pnlPct: number;
}

export function computeLeaderboard(posts: Post[], users: UserProfile[], now: number, period: LeaderboardPeriod): LeaderboardRow[] {
  const closed = closedTrades(posts).map((p) => ({ authorId: p.authorId, exitDate: p.trade!.exitDate!, pnlPct: p.trade!.pnlPct }));
  return leaderboardFromClosed(closed, users, now, period);
}

export function leaderboardFromClosed(closed: ClosedTrade[], users: UserProfile[], now: number, period: LeaderboardPeriod): LeaderboardRow[] {
  const since = now - periodDays[period] * MS.day;
  const byUser = new Map<string, number[]>();
  for (const t of closed) {
    const exit = Date.parse(t.exitDate);
    if (exit < since || exit > now) continue;
    const list = byUser.get(t.authorId) ?? [];
    list.push(t.pnlPct);
    byUser.set(t.authorId, list);
  }
  const userById = new Map(users.map((u) => [u.id, u]));
  const rows: Omit<LeaderboardRow, "rank">[] = [];
  for (const [id, pnls] of byUser) {
    const user = userById.get(id);
    if (!user || pnls.length < lbConfig.minClosedTrades) continue;
    rows.push({ user, closedTrades: pnls.length, ...leaderboardScore(pnls) });
  }
  return rows
    .sort((a, b) => b.score - a.score || b.closedTrades - a.closedTrades)
    .slice(0, lbConfig.rows)
    .map((r, i) => ({ ...r, rank: i + 1 }));
}

/** The community's pick: the lesson post with the most "Great lesson" reactions in the last week. */
export function bestLessonOfWeek(posts: Post[], now: number): Post | null {
  const since = now - 7 * MS.day;
  let best: Post | null = null;
  for (const p of posts) {
    if (p.type !== "lesson" || p.status !== "published" || Date.parse(p.createdAt) < since) continue;
    if (!best || (p.reactions.great_lesson ?? 0) > (best.reactions.great_lesson ?? 0)) best = p;
  }
  return best;
}

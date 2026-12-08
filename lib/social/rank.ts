import type { Post } from "@/lib/types";

/**
 * Floor ranking: helpful feedback, lessons and engagement velocity with time decay.
 * Never ranks by raw profit size, which would reward gambling.
 */
export function floorScore(p: Post, now: number): number {
  const hours = Math.max(1, (now - Date.parse(p.createdAt)) / 3_600_000);
  const reactions = Object.values(p.reactions).reduce((s, n) => s + (n ?? 0), 0);
  const lessonBoost = p.type === "lesson" ? 1.4 : p.trade?.open === false || p.debrief ? 1.1 : 1;
  const thoughtful = (p.thesis ? 1 : 0) + (p.outcome ? 1 : 0);
  const engagement = p.helpfulFeedback * 4 + p.commentCount * 1.5 + reactions + thoughtful * 5;
  return (engagement * lessonBoost) / Math.pow(hours + 2, 1.2);
}

export type FloorFeed = "for_you" | "following" | "wins" | "losses" | "lessons";

export function filterFloor(posts: Post[], feed: FloorFeed, now: number, following: string[]): Post[] {
  let list = posts;
  if (feed === "wins") list = posts.filter((p) => p.trade && p.trade.pnlPct > 0);
  if (feed === "losses") list = posts.filter((p) => p.trade && p.trade.pnlPct < 0);
  if (feed === "lessons") list = posts.filter((p) => p.type === "lesson" || p.debrief);
  if (feed === "following") list = posts.filter((p) => following.includes(p.authorId));
  return [...list].sort((a, b) => floorScore(b, now) - floorScore(a, now));
}

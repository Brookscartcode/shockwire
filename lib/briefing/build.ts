import type { Playbook } from "@/lib/types";

/** The Daily Briefing payload (BUILD_PROMPT 8): three events, three movers and one lesson. */
export interface BriefingPayload {
  day: string;
  intro: string;
  events: { id: string; slug: string; title: string; category: string; severity: number; measured: number | null; occurredAt: string; isSample: boolean }[];
  movers: { symbol: string; name: string; price: number; changePct: number; delayed: boolean }[];
  lesson: Pick<Playbook, "slug" | "title" | "bullets" | "caveat"> | null;
  isSample: boolean;
}

/** Most different movers first: biggest absolute moves, keeping at least one from each side when possible. */
export function pickMovers<T extends { symbol: string; changePct: number }>(gainers: T[], losers: T[], n: number): T[] {
  const out: T[] = [];
  const g = [...gainers].sort((a, b) => b.changePct - a.changePct);
  const l = [...losers].sort((a, b) => a.changePct - b.changePct);
  if (g[0]) out.push(g.shift()!);
  if (l[0] && out.length < n) out.push(l.shift()!);
  const rest = [...g, ...l].sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct));
  for (const m of rest) {
    if (out.length >= n) break;
    if (!out.some((x) => x.symbol === m.symbol)) out.push(m);
  }
  return out;
}

export function ruleIntro(p: Pick<BriefingPayload, "events" | "movers">): string {
  const lead = p.events[0];
  const mover = p.movers[0];
  const parts: string[] = [];
  if (lead) parts.push(`${p.events.length === 1 ? "One event" : `${p.events.length} events`} to know, led by "${lead.title.replace(/^Sample:\s*/, "")}".`);
  if (mover) parts.push(`Biggest mover: ${mover.symbol} ${mover.changePct >= 0 ? "▲ +" : "▼ "}${mover.changePct.toFixed(1)}%.`);
  return (parts.join(" ") || "A quiet morning. Here's one lesson to take with you.").slice(0, 220);
}

/** Rotate lessons by day so everyone sees the same one. */
export function lessonForDay<T>(lessons: T[], day: string): T | null {
  if (!lessons.length) return null;
  const n = Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
  return lessons[n % lessons.length];
}

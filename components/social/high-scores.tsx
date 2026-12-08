"use client";

import Link from "next/link";
import { useState } from "react";
import { leaderboard } from "@/config/social";
import type { LeaderboardRow } from "@/lib/types";
import { cn } from "@/lib/utils/cn";
import { Segmented } from "@/components/ui/segmented";
import { Tooltip } from "@/components/ui/tooltip";

const ordinal = (n: number) => `${n}${n === 1 ? "ST" : n === 2 ? "ND" : n === 3 ? "RD" : "TH"}`;

/** Arcade high-score table. Ranked by a risk-aware score, labeled self-reported. */
export function HighScores({ weekly, monthly, limit = 5 }: { weekly: LeaderboardRow[]; monthly: LeaderboardRow[]; limit?: number }) {
  const [period, setPeriod] = useState<"weekly" | "monthly">("weekly");
  const rows = (period === "weekly" ? weekly : monthly).slice(0, limit);
  return (
    <section aria-labelledby="hs-title" className="rounded-panel border border-gridline bg-glass">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gridline px-4 py-3">
        <h2 id="hs-title" className="font-display text-lg font-semibold">High scores</h2>
        <Segmented
          label="Leaderboard period"
          value={period}
          onChange={setPeriod}
          size="sm"
          options={[
            { value: "weekly", label: "Week" },
            { value: "monthly", label: "Month" },
          ]}
        />
      </div>
      <table className="readout w-full text-left text-lg">
        <caption className="sr-only">
          {period === "weekly" ? "Weekly" : "Monthly"} leaderboard, self-reported trades, minimum {leaderboard.minClosedTrades} closed trades
        </caption>
        <thead>
          <tr className="text-sm text-steel">
            <th scope="col" className="py-1.5 pl-4 font-normal">Rank</th>
            <th scope="col" className="py-1.5 font-normal">Player</th>
            <th scope="col" className="py-1.5 text-right font-normal">Score</th>
            <th scope="col" className="py-1.5 pr-4 text-right font-normal">Trades</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.user.id} className={cn("border-t border-gridline/60", r.rank === 1 && "text-amber")}>
              <td className="py-1.5 pl-4">{ordinal(r.rank)}</td>
              <td className="py-1.5">
                <Link href={`/social?user=${r.user.handle}`} className="hover:text-magenta">
                  {r.user.handle.toUpperCase().slice(0, 12)}
                </Link>
              </td>
              <td className={cn("py-1.5 text-right", r.score >= 0 ? "" : "text-steel")}>
                {r.score >= 0 ? "+" : "−"}
                {Math.abs(r.score).toFixed(1)}
              </td>
              <td className="py-1.5 pr-4 text-right text-steel">{r.closedTrades}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex items-center justify-between gap-2 border-t border-gridline px-4 py-2 text-xs text-steel">
        <span>Self-reported. Minimum {leaderboard.minClosedTrades} closed trades.</span>
        <Tooltip
          content={`Score = average return per closed trade minus ${leaderboard.lossPenalty} × the largest single loss. It rewards consistency, not one lucky bet.`}
        >
          <button type="button" className="min-h-9 text-signal hover:underline">How scoring works</button>
        </Tooltip>
      </div>
    </section>
  );
}

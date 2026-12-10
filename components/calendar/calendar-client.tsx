"use client";

import Link from "next/link";
import { useState } from "react";
import { expectedMove } from "@/config/calendar";
import type { CalendarItem } from "@/lib/providers/mock/world";
import { useUserState } from "@/lib/client/account";
import { utcDay } from "@/lib/utils/time";
import { cn } from "@/lib/utils/cn";
import { Segmented } from "@/components/ui/segmented";
import { Move } from "@/components/ui/move";
import { Monogram } from "@/components/ui/badges";
import { DemoBadge } from "@/components/ui/badges";

type Filter = "all" | "earnings" | "macro" | "watchlist";

const dayLabel = (iso: string, now: number) => {
  const d = Date.parse(iso);
  const diff = Math.round((d - utcDay(now)) / 86_400_000);
  const name = new Date(d).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" });
  return diff === 0 ? `Today, ${name}` : diff === 1 ? `Tomorrow, ${name}` : diff === -1 ? `Yesterday, ${name}` : name;
};

/** Calendar of scheduled releases: the expected move before, the measured move after. */
export function CalendarClient({ items, now }: { items: CalendarItem[]; now: number }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [guest] = useUserState();
  const watch = new Set(guest.watchlist);
  const shown = items.filter((i) => (filter === "all" ? true : filter === "watchlist" ? watch.has(i.symbol) : i.kind === filter));
  // Today and what's ahead first; the days already reported follow, most recent first.
  const allDays = [...new Set(shown.map((i) => i.day))];
  const today = utcDay(now);
  const days = [...allDays.filter((d) => Date.parse(d) >= today), ...allDays.filter((d) => Date.parse(d) < today).reverse()];
  const firstPast = days.find((d) => Date.parse(d) < today);

  return (
    <div className="space-y-4 px-3 pb-6 sm:px-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="measure text-sm text-steel">
          The move the market expects before each release, then the move it made. Expected moves for earnings use the stock&apos;s
          typical daily move; macro releases use the fund that usually reacts most.
        </p>
        <DemoBadge />
      </div>
      <Segmented
        label="Show"
        value={filter}
        onChange={setFilter}
        size="sm"
        className="w-full max-w-md"
        options={[
          { value: "all", label: "All" },
          { value: "earnings", label: "Earnings" },
          { value: "macro", label: "Economy" },
          { value: "watchlist", label: "Watchlist" },
        ]}
      />
      {days.length === 0 ? (
        <p className="rounded-panel border border-gridline bg-glass p-4 text-sm text-steel">
          {filter === "watchlist" ? "Nothing on your watchlist reports in the next two weeks. Add tickers from any stock page." : "Nothing scheduled."}
        </p>
      ) : null}
      {days.map((day) => {
        const past = Date.parse(day) < utcDay(now);
        return (
          <section key={day} aria-labelledby={`d-${day}`}>
            {day === firstPast ? <p className="mb-3 mt-6 border-t border-gridline pt-4 font-display text-lg font-semibold">Already reported</p> : null}
            <h2 id={`d-${day}`} className={cn("mb-1 text-sm font-semibold", past ? "text-steel" : "text-ice")}>{dayLabel(day, now)}</h2>
            <ul className="hairline rounded-panel border border-gridline bg-glass">
              {shown
                .filter((i) => i.day === day)
                .map((i) => {
                  const surprise = i.measuredPct !== null && Math.abs(i.measuredPct) >= i.expectedMovePct * expectedMove.surpriseRatio;
                  return (
                    <li key={i.id} className="flex items-center gap-3 px-3 py-2.5">
                      <Monogram symbol={i.symbol} size={28} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{i.title}</p>
                        <p className="text-xs text-steel">
                          <Link href={`/stocks/${i.symbol}`} className="readout text-sm text-ice hover:text-signal">{i.symbol}</Link>{" "}
                          {i.time}
                          {watch.has(i.symbol) ? <span className="ml-2 text-signal">On your watchlist</span> : null}
                        </p>
                      </div>
                      <div className="shrink-0 text-right text-xs">
                        <p className="text-steel">
                          Expected <span className="tabular-nums text-ice">±{i.expectedMovePct.toFixed(1)}%</span>
                        </p>
                        {i.measuredPct !== null ? (
                          <p className="mt-0.5 inline-flex items-center gap-1">
                            Moved <Move value={i.measuredPct} />
                            {surprise ? <span className="rounded-full border border-amber/60 px-1.5 text-amber">Bigger than expected</span> : null}
                          </p>
                        ) : (
                          <p className="mt-0.5 text-steel">{past || Date.parse(day) === utcDay(now) ? "Measuring" : "Upcoming"}</p>
                        )}
                      </div>
                    </li>
                  );
                })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

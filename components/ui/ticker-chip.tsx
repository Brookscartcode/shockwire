"use client";

import Link from "next/link";
import { cn } from "@/lib/utils/cn";
import { direction, formatPct } from "@/lib/utils/format";
import { useCountUp } from "./live";

/** A tappable ticker with its move since the event. Opens the stock page. */
export function TickerChip({
  symbol,
  movePct,
  countUp = false,
  size = "md",
}: {
  symbol: string;
  movePct: number;
  countUp?: boolean;
  size?: "md" | "sm";
}) {
  const v = useCountUp(movePct, countUp);
  const dir = direction(movePct);
  return (
    <Link
      href={`/stocks/${encodeURIComponent(symbol)}`}
      className={cn(
        "group inline-flex min-h-11 items-center gap-2 rounded-full border border-gridline bg-glass pl-3 pr-2.5 hover:border-steel hover:bg-glass-raised",
        size === "sm" && "min-h-9 pl-2.5 pr-2",
      )}
      aria-label={`${symbol} ${dir === "up" ? "up" : dir === "down" ? "down" : "unchanged"} ${formatPct(movePct)} since the event`}
    >
      <span className="readout text-lg leading-none text-ice">{symbol}</span>
      <span className={cn("text-sm font-semibold tabular-nums", dir === "up" ? "text-up" : dir === "down" ? "text-down" : "text-steel")}>
        <span aria-hidden="true" className="mr-0.5 text-[0.7em]">
          {dir === "up" ? "▲" : dir === "down" ? "▼" : "■"}
        </span>
        {formatPct(v)}
      </span>
    </Link>
  );
}

"use client";

import Link from "next/link";
import { useDeferredValue, useId, useMemo, useState } from "react";
import { categories } from "@/config/feed";
import type { MarketEvent } from "@/lib/types";
import { cn } from "@/lib/utils/cn";
import { formatPct, shortDate } from "@/lib/utils/format";
import { FilterChip, Chip } from "@/components/ui/chip";
import { ImpactMeter } from "@/components/ui/impact-meter";

type Row = Pick<MarketEvent, "id" | "slug" | "title" | "category" | "countries" | "occurredAt" | "severityPredicted" | "severityMeasured" | "tickers" | "status">;
type Sort = "newest" | "move" | "impact";

/** Phase 1 searches the sample set in the browser; Phase 2 moves search to Postgres (pg_trgm + full text). */
export function DatabaseClient({ rows, now }: { rows: Row[]; now: number }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("all");
  const [minImpact, setMinImpact] = useState(1);
  const [sort, setSort] = useState<Sort>("newest");
  const deferred = useDeferredValue(q.trim().toLowerCase());
  const inputId = useId();

  const results = useMemo(() => {
    const list = rows.filter((r) => {
      if (cat !== "all" && r.category !== cat) return false;
      if ((r.severityMeasured ?? r.severityPredicted) < minImpact) return false;
      if (!deferred) return true;
      return (
        r.title.toLowerCase().includes(deferred) ||
        r.tickers.some((t) => t.symbol.toLowerCase() === deferred) ||
        r.countries.some((c) => c.toLowerCase() === deferred)
      );
    });
    const biggest = (r: Row) => Math.max(...r.tickers.map((t) => Math.abs(t.movePct)));
    return list.sort((a, b) =>
      sort === "newest"
        ? Date.parse(b.occurredAt) - Date.parse(a.occurredAt)
        : sort === "move"
          ? biggest(b) - biggest(a)
          : (b.severityMeasured ?? b.severityPredicted) - (a.severityMeasured ?? a.severityPredicted),
    );
  }, [rows, cat, minImpact, sort, deferred]);

  return (
    <div className="space-y-3 px-3 sm:px-4">
      <div>
        <label htmlFor={inputId} className="sr-only">Search events, tickers and countries</label>
        <input
          id={inputId}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search events, tickers (XLE) or countries (TW)"
          className="min-h-12 w-full rounded-panel border border-steel bg-glass px-4 text-ice placeholder:text-steel focus:border-signal"
        />
      </div>
      <div className="no-scrollbar relative -mx-3 flex gap-1.5 overflow-x-auto px-3" role="toolbar" aria-label="Category">
        <FilterChip active={cat === "all"} onClick={() => setCat("all")}>All</FilterChip>
        {categories.map((c) => (
          <FilterChip key={c.id} active={cat === c.id} onClick={() => setCat(c.id)}>{c.label}</FilterChip>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-2 text-steel">
          Impact at least
          <select value={minImpact} onChange={(e) => setMinImpact(Number(e.target.value))} className="min-h-11 rounded-panel border border-gridline bg-glass px-2 text-ice">
            {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n === 1 ? "Any" : n}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-steel">
          Sort
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="min-h-11 rounded-panel border border-gridline bg-glass px-2 text-ice">
            <option value="newest">Newest</option>
            <option value="move">Biggest move</option>
            <option value="impact">Impact</option>
          </select>
        </label>
        <span className="ml-auto text-steel" aria-live="polite">{results.length} events</span>
      </div>
      {results.length === 0 ? (
        <p className="py-10 text-center text-steel">No events match. Try a ticker symbol, a country code or fewer filters.</p>
      ) : (
        <ul className="hairline border-y border-gridline">
          {results.map((r) => {
            const top = [...r.tickers].sort((a, b) => Math.abs(b.movePct) - Math.abs(a.movePct))[0];
            const old = now - Date.parse(r.occurredAt) > 30 * 86_400_000;
            return (
              <li key={r.id}>
                <Link href={`/events/${r.slug}`} className="grid grid-cols-[1fr_auto] gap-3 py-3 hover:bg-glass">
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2 text-xs text-steel">
                      {shortDate(r.occurredAt)}
                      <Chip>{categories.find((c) => c.id === r.category)?.label}</Chip>
                      {old && (r.severityMeasured ?? r.severityPredicted) >= 4 ? <Chip tone="amber">Greatest hits</Chip> : null}
                    </span>
                    <span className="mt-1 block text-sm">{r.title.replace(/^Sample archive:\s*/, "")}</span>
                    <span className="mt-1 block"><ImpactMeter predicted={r.severityPredicted} measured={r.severityMeasured} size="sm" /></span>
                  </span>
                  {top ? (
                    <span className="text-right">
                      <span className="readout block text-lg leading-none">{top.symbol}</span>
                      <span className={cn("text-sm tabular-nums", top.movePct >= 0 ? "text-up" : "text-down")}>
                        {top.movePct >= 0 ? "▲" : "▼"}{formatPct(top.movePct, 1)}
                      </span>
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

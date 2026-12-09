"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useDeferredValue, useEffect, useId, useRef, useState } from "react";
import { can } from "@/lib/billing/entitlements";
import { usePlan, useUpgrade } from "@/lib/client/billing";
import { categories, regions } from "@/config/feed";
import { eventSearchSchema, searchParamsToRecord, type EventSearchResult, type EventSearchRow } from "@/lib/search/schema";
import { shortDate } from "@/lib/utils/format";
import { FilterChip, Chip } from "@/components/ui/chip";
import { ImpactMeter } from "@/components/ui/impact-meter";
import { Move } from "@/components/ui/move";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

const SELECT = "min-h-11 rounded-panel border border-gridline bg-glass px-2 text-sm text-ice";

/** Event database: every filter lives in the URL, so a search can be shared or bookmarked. */
export function DatabaseClient({ initial }: { initial: EventSearchResult }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const filters = eventSearchSchema.parse(searchParamsToRecord(new URLSearchParams(params.toString())));
  const [q, setQ] = useState(filters.q ?? "");
  const deferredQ = useDeferredValue(q);
  const inputId = useId();
  const isDefault = params.toString() === "";

  const setParam = (patch: Record<string, string | number | undefined>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined || v === "" || v === "all") next.delete(k);
      else next.set(k, String(v));
    }
    if (!("page" in patch)) next.delete("page");
    router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
  };

  // Debounce typing into the URL.
  useEffect(() => {
    if ((filters.q ?? "") === deferredQ.trim()) return;
    const t = window.setTimeout(() => setParam({ q: deferredQ.trim() || undefined }), 250);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deferredQ]);

  const key = params.toString();
  const { data, isFetching, isError } = useQuery({
    queryKey: ["event-search", key],
    queryFn: async (): Promise<EventSearchResult> => {
      const res = await fetch(`/api/events/search?${key}`);
      if (!res.ok) throw new Error("Search failed");
      return res.json();
    },
    initialData: isDefault ? initial : undefined,
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });

  const result = data;
  const plan = usePlan();
  const { openUpgrade } = useUpgrade();
  const active =
    Number(Boolean(filters.region)) + Number(Boolean(filters.status)) + Number(Boolean(filters.direction)) + Number(filters.minMove > 0) + Number(filters.minImpact > 1) + Number(Boolean(filters.ticker)) + Number(Boolean(filters.from || filters.to));

  return (
    <div className="space-y-3 px-3 sm:px-4">
      <div>
        <label htmlFor={inputId} className="sr-only">
          Search events, tickers, countries and stories
        </label>
        <input
          id={inputId}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search events, tickers (XLE) or countries (TW)"
          className="min-h-12 w-full rounded-panel border border-steel bg-glass px-4 text-ice placeholder:text-steel focus:border-signal"
        />
      </div>
      <div className="no-scrollbar relative -mx-3 flex gap-1.5 overflow-x-auto px-3" role="toolbar" aria-label="Category">
        <FilterChip active={!filters.category} onClick={() => setParam({ category: undefined })}>
          All
        </FilterChip>
        {categories.map((c) => (
          <FilterChip key={c.id} active={filters.category === c.id} onClick={() => setParam({ category: c.id })}>
            {c.label}
          </FilterChip>
        ))}
      </div>

      <details className="group rounded-panel border border-gridline bg-glass" open={active > 0 ? true : undefined}>
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between px-3 text-sm">
          <span>
            More filters{active ? <span className="ml-1 text-signal">({active} on)</span> : null}
          </span>
          <span aria-hidden="true" className="text-steel transition-transform group-open:rotate-90">
            ▸
          </span>
        </summary>
        <div className="grid grid-cols-2 gap-3 border-t border-gridline p-3 text-sm sm:grid-cols-3">
          <label className="flex flex-col gap-1 text-steel">
            Region
            <select value={filters.region ?? "all"} onChange={(e) => setParam({ region: e.target.value })} className={SELECT}>
              <option value="all">Everywhere</option>
              {regions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-steel">
            Impact at least
            <select value={filters.minImpact} onChange={(e) => setParam({ minImpact: Number(e.target.value) > 1 ? e.target.value : undefined })} className={SELECT}>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? "Any" : `${n} of 5`}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-steel">
            Status
            <select value={filters.status ?? "all"} onChange={(e) => setParam({ status: e.target.value })} className={SELECT}>
              <option value="all">Any</option>
              <option value="confirmed">Confirmed</option>
              <option value="developing">Developing</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-steel">
            Move direction
            <select value={filters.direction ?? "all"} onChange={(e) => setParam({ direction: e.target.value })} className={SELECT}>
              <option value="all">Up or down</option>
              <option value="up">Up</option>
              <option value="down">Down</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-steel">
            Move at least
            <select value={filters.minMove} onChange={(e) => setParam({ minMove: Number(e.target.value) > 0 ? e.target.value : undefined })} className={SELECT}>
              {[0, 1, 2, 3, 5, 10].map((n) => (
                <option key={n} value={n}>
                  {n === 0 ? "Any size" : `${n}%`}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-steel">
            Ticker
            <input
              defaultValue={filters.ticker ?? ""}
              onBlur={(e) => setParam({ ticker: e.target.value.trim().toUpperCase() || undefined })}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
              placeholder="e.g. XLE"
              maxLength={10}
              className={`${SELECT} uppercase placeholder:normal-case placeholder:text-steel`}
            />
          </label>
          <label className="flex flex-col gap-1 text-steel">
            From
            <input type="date" value={filters.from ?? ""} onChange={(e) => setParam({ from: e.target.value })} className={SELECT} />
          </label>
          <label className="flex flex-col gap-1 text-steel">
            To
            <input type="date" value={filters.to ?? ""} onChange={(e) => setParam({ to: e.target.value })} className={SELECT} />
          </label>
          {active ? (
            <Button
              variant="ghost"
              size="sm"
              className="self-end"
              onClick={() => setParam({ region: undefined, status: undefined, direction: undefined, minMove: undefined, minImpact: undefined, ticker: undefined, from: undefined, to: undefined })}
            >
              Clear filters
            </Button>
          ) : null}
        </div>
      </details>

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-2 text-steel">
          Sort
          <select value={filters.sort} onChange={(e) => setParam({ sort: e.target.value === "newest" ? undefined : e.target.value })} className={SELECT}>
            <option value="newest">Newest</option>
            {filters.q ? <option value="relevance">Best match</option> : null}
            <option value="move">Biggest move</option>
            <option value="impact">Impact</option>
          </select>
        </label>
        {can(plan, "csvExport") ? (
          <a href={`/api/database/export?${key}`} download className="inline-flex min-h-11 items-center text-signal hover:underline">
            Export CSV
          </a>
        ) : (
          <button type="button" onClick={() => openUpgrade("csvExport")} className="inline-flex min-h-11 items-center text-steel hover:text-ice">
            Export CSV <span className="ml-1.5 rounded-full border border-violet/60 px-1.5 text-[11px] text-violet">Pro</span>
          </button>
        )}
        <span className="ml-auto text-steel" aria-live="polite">
          {isError ? "Search didn't load. Try again." : result ? `${result.total} events${isFetching ? "…" : ""}` : "Searching…"}
        </span>
      </div>

      {!result ? (
        <div className="space-y-px" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : result.rows.length === 0 ? (
        <p className="py-10 text-center text-steel">No events match. Try a ticker symbol, a country code or fewer filters.</p>
      ) : (
        <ul className="hairline border-y border-gridline">
          {result.rows.map((r) => (
            <ResultRow key={r.id} r={r} />
          ))}
        </ul>
      )}

      {result && result.total > (filters.page + 1) * result.rows.length && result.rows.length > 0 ? (
        <div className="flex justify-center gap-2">
          {filters.page > 0 ? (
            <Button variant="secondary" size="sm" onClick={() => setParam({ page: filters.page - 1 || undefined })}>
              Newer
            </Button>
          ) : null}
          <Button variant="secondary" size="sm" onClick={() => setParam({ page: filters.page + 1 })}>
            More results
          </Button>
        </div>
      ) : null}

      {result && result.windowDays && result.lockedCount > 0 ? (
        <LockedArchive count={result.lockedCount} days={result.windowDays} onUpgrade={() => openUpgrade("archive")} />
      ) : null}
    </div>
  );
}

/**
 * Older rows, blurred (BUILD_PROMPT 9.2). The rows are placeholders, not the locked events: nothing past
 * the window is sent to free accounts. Scrolling here opens the upgrade sheet once per session.
 */
function LockedArchive({ count, days, onUpgrade }: { count: number; days: number; onUpgrade: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      try {
        if (sessionStorage.getItem("sw:archive-paywall")) return;
        sessionStorage.setItem("sw:archive-paywall", "1");
      } catch {
        return;
      }
      onUpgrade();
    }, { threshold: 0.6 });
    io.observe(el);
    return () => io.disconnect();
  }, [onUpgrade]);
  return (
    <div ref={ref} className="relative overflow-hidden rounded-panel border border-violet/50">
      <ul aria-hidden="true" className="hairline pointer-events-none select-none blur-[5px]">
        {[0, 1, 2].map((i) => (
          <li key={i} className="grid grid-cols-[1fr_auto] gap-3 px-3 py-3">
            <span>
              <span className="block h-3 w-24 rounded bg-gridline" />
              <span className="mt-2 block h-4 w-4/5 rounded bg-steel/40" />
            </span>
            <span className="h-6 w-14 rounded bg-steel/40" />
          </li>
        ))}
      </ul>
      <div className="synth-grid absolute inset-0 flex flex-col items-center justify-center gap-2 bg-void/60 p-4 text-center">
        <p className="text-sm">
          Free accounts search the last {days} days plus Greatest hits. <span className="text-violet">{count} older events</span> match.
        </p>
        <Button variant="upgrade" size="sm" onClick={onUpgrade}>
          See the full archive
        </Button>
      </div>
    </div>
  );
}

function ResultRow({ r }: { r: EventSearchRow }) {
  const top = r.tickers[0];
  return (
    <li>
      <Link href={`/events/${r.slug}`} className="grid grid-cols-[1fr_auto] gap-3 py-3 hover:bg-glass">
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-2 text-xs text-steel">
            {shortDate(r.occurredAt)}
            <Chip>{categories.find((c) => c.id === r.category)?.label ?? r.category}</Chip>
            {r.status === "developing" ? <Chip tone="amber">Developing</Chip> : null}
            {r.greatestHit ? <Chip tone="amber">Greatest hits</Chip> : null}
          </span>
          <span className="mt-1 block text-sm">{r.title.replace(/^Sample archive:\s*/, "")}</span>
          <span className="mt-1 block">
            <ImpactMeter predicted={r.severityPredicted} measured={r.severityMeasured} size="sm" />
          </span>
        </span>
        {top ? (
          <span className="text-right">
            <span className="readout block text-lg leading-none">{top.symbol}</span>
            <Move value={top.movePct} digits={1} className="text-sm" />
          </span>
        ) : null}
      </Link>
    </li>
  );
}

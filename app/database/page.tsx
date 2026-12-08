import type { Metadata } from "next";
import { Suspense } from "react";
import { getFeedSnapshot } from "@/lib/data";
import { archiveAccess } from "@/config/plans";
import type { EventSearchResult } from "@/lib/search/schema";
import { NewsHeader } from "@/components/feed/news-header";
import { DatabaseClient } from "@/components/hotspots/database-client";
import { DemoBadge } from "@/components/ui/badges";

export const metadata: Metadata = {
  title: "Event Impact Database",
  description: "Every world event linked to the stocks it moved, with measured price reactions.",
};

/** First paint comes from the cached snapshot; every filter change asks /api/events/search. */
async function initialResults(): Promise<EventSearchResult> {
  const feed = await getFeedSnapshot();
  const rows = [...feed.live, ...feed.archive]
    .filter((e) => feed.now - Date.parse(e.occurredAt) <= 30 * 86_400_000 || (e.severityMeasured ?? e.severityPredicted) >= archiveAccess.greatestHitsMinImpact)
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
  return {
    rows: rows.slice(0, archiveAccess.pageSize).map((e) => ({
      id: e.id,
      slug: e.slug,
      title: e.title,
      category: e.category,
      region: e.region,
      countries: e.countries,
      occurredAt: e.occurredAt,
      severityPredicted: e.severityPredicted,
      severityMeasured: e.severityMeasured,
      status: e.baseStatus,
      isSample: e.isSample,
      greatestHit: feed.now - Date.parse(e.occurredAt) > 30 * 86_400_000,
      tickers: [...e.tickers].sort((a, b) => Math.abs(b.movePct) - Math.abs(a.movePct)).slice(0, 3).map((t) => ({ symbol: t.symbol, movePct: t.movePct })),
    })),
    total: rows.length,
    lockedCount: feed.live.length + feed.archive.length - rows.length,
    windowDays: 30,
    tookMs: 0,
    backend: "memory",
  };
}

export default async function DatabasePage() {
  const initial = await initialResults();
  return (
    <div className="mx-auto max-w-3xl">
      <NewsHeader current="database" demoBadge={false} />
      <div className="flex items-start justify-between gap-3 px-3 pb-3 sm:px-4">
        <div>
          <h1 className="font-display text-2xl font-bold">Event Impact Database</h1>
          <p className="text-sm text-steel">Every event, the tickers it moved and how much.</p>
        </div>
        <DemoBadge className="mt-1 shrink-0" />
      </div>
      <Suspense fallback={<div className="h-96" />}>
        <DatabaseClient initial={initial} />
      </Suspense>
    </div>
  );
}

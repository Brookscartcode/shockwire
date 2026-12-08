import type { Metadata } from "next";
import { getFeedSnapshot } from "@/lib/data";
import { NewsHeader } from "@/components/feed/news-header";
import { DatabaseClient } from "@/components/hotspots/database-client";

export const metadata: Metadata = { title: "Event Impact Database", description: "Every world event linked to the stocks it moved, with measured price reactions." };

export default async function DatabasePage() {
  const feed = await getFeedSnapshot();
  const rows = [...feed.live, ...feed.archive].map((e) => ({
    id: e.id, slug: e.slug, title: e.title, category: e.category, countries: e.countries, occurredAt: e.occurredAt,
    severityPredicted: e.severityPredicted, severityMeasured: e.severityMeasured, tickers: e.tickers, status: e.status,
  }));
  return (
    <div className="mx-auto max-w-3xl">
      <NewsHeader current="database" />
      <div className="px-3 pb-3 sm:px-4">
        <h1 className="font-display text-2xl font-bold">Event Impact Database</h1>
        <p className="text-sm text-steel">Every event, the tickers it moved and how much.</p>
      </div>
      <DatabaseClient rows={rows} now={feed.now} />
    </div>
  );
}

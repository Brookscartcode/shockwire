import type { Metadata } from "next";
import { categories } from "@/config/feed";
import { getFeedSnapshot } from "@/lib/data";
import { WrappedClient } from "@/components/wrapped/wrapped-client";

export const metadata: Metadata = {
  title: "Your year, wrapped",
  description: "The events that moved markets this year, and the calls, saves and streaks you made along the way.",
};

const categoryLabel = Object.fromEntries(categories.map((c) => [c.id, c.label]));

export default async function WrappedPage() {
  const feed = await getFeedSnapshot();
  const all = [...feed.live, ...feed.archive];
  const impact = (e: (typeof all)[number]) => e.severityMeasured ?? e.severityPredicted;
  const top = [...all]
    .sort((a, b) => impact(b) - impact(a) || Math.abs(b.tickers[0]?.movePct ?? 0) - Math.abs(a.tickers[0]?.movePct ?? 0))
    .slice(0, 3)
    .map((e) => ({ slug: e.slug, title: e.title.replace(/^Sample archive:\s*/, ""), impact: impact(e), symbol: e.tickers[0]?.symbol ?? "", movePct: e.tickers[0]?.movePct ?? 0 }));
  const counts = new Map<string, number>();
  for (const e of all) counts.set(e.category, (counts.get(e.category) ?? 0) + 1);
  const [topCat, topCatCount] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0] ?? ["", 0];
  const biggest = all
    .flatMap((e) => e.tickers.map((t) => ({ ...t, slug: e.slug, title: e.title.replace(/^Sample archive:\s*/, "") })))
    .sort((a, b) => Math.abs(b.movePct) - Math.abs(a.movePct))[0];
  const year = new Date(feed.now).getUTCFullYear();
  return (
    <div className="mx-auto max-w-2xl px-3 pt-6 sm:px-4">
      <WrappedClient
        year={year}
        world={{
          events: all.length,
          tickersMoved: new Set(all.flatMap((e) => e.tickers.map((t) => t.symbol))).size,
          topCategory: { label: categoryLabel[topCat] ?? topCat, count: topCatCount },
          top,
          biggest: biggest ? { symbol: biggest.symbol, movePct: biggest.movePct, slug: biggest.slug, title: biggest.title } : null,
        }}
        predictionIds={all.filter((e) => e.prediction).map((e) => e.prediction!.id)}
        eventIds={all.map((e) => e.id)}
      />
    </div>
  );
}

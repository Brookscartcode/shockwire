import type { Metadata } from "next";
import { getFeedSnapshot, getRadar } from "@/lib/data";
import { NewsHeader } from "@/components/feed/news-header";
import { HotspotsClient } from "@/components/hotspots/hotspots-client";

export const metadata: Metadata = { title: "Hotspots: where world events are moving markets" };

export default async function HotspotsPage() {
  const [feed, radar] = await Promise.all([getFeedSnapshot(), getRadar()]);
  const events = [...feed.live, ...feed.archive].map((e) => ({
    id: e.id, slug: e.slug, title: e.title, status: e.status, baseStatus: e.baseStatus, hotspotId: e.hotspotId, storyId: e.storyId, tickers: e.tickers, occurredAt: e.occurredAt,
  }));
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="sr-only">Hotspots</h1>
      <NewsHeader current="hotspots" />
      <HotspotsClient radar={radar} hotspots={feed.hotspots} stories={feed.stories} events={events} now={feed.now} />
    </div>
  );
}

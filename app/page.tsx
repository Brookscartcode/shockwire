import { getFeedSnapshot, getRadar } from "@/lib/data";
import { FeedClient } from "@/components/feed/feed-client";
import { NewsHeader } from "@/components/feed/news-header";

export default async function NewsPage() {
  const [snapshot, radar] = await Promise.all([getFeedSnapshot(), getRadar()]);
  return (
    <div style={{ "--news-h": "108px" } as React.CSSProperties}>
      <h1 className="sr-only">News: the impact feed</h1>
      <NewsHeader current="feed" />
      <FeedClient snapshot={snapshot} radar={radar} />
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { brand } from "@/config/brand";
import { floorFeeds } from "@/config/social";
import { loadFloor } from "@/lib/floor/read";
import { postViewerFor } from "@/lib/floor/view";
import type { FloorFeed } from "@/lib/social/rank";
import { cn } from "@/lib/utils/cn";
import { PostCard } from "@/components/social/trade-ticket";
import { HighScores } from "@/components/social/high-scores";
import { DemoBadge } from "@/components/ui/badges";
import { Skeleton } from "@/components/ui/skeleton";
import { PostTradeButton } from "@/components/social/post-trade-button";

export const metadata: Metadata = { title: `${brand.floorName}: trades, lessons and feedback` };

const TICKER = /^[A-Z][A-Z0-9.\-]{0,9}$/;

async function Floor({ searchParams }: { searchParams: PageProps<"/social">["searchParams"] }) {
  const sp = await searchParams;
  // Old profile links: /social?user=handle now lives at /u/handle.
  if (typeof sp.user === "string" && /^[a-z0-9_]{3,20}$/i.test(sp.user)) redirect(`/u/${sp.user}`);
  const feedParam = typeof sp.feed === "string" ? sp.feed : "for_you";
  const feed = (floorFeeds.some((f) => f.id === feedParam) ? feedParam : "for_you") as FloorFeed;
  const tickerParam = typeof sp.ticker === "string" ? sp.ticker.toUpperCase() : null;
  const ticker = tickerParam && TICKER.test(tickerParam) ? tickerParam : null;
  const floor = await loadFloor({ feed, ticker });
  const users = new Map(floor.users.map((u) => [u.id, u]));
  const posts = floor.posts.filter((p) => users.has(p.authorId));
  const lesson = floor.bestLesson && users.get(floor.bestLesson.authorId) ? floor.bestLesson : null;
  const qs = (id: string) => {
    const p = new URLSearchParams();
    if (id !== "for_you") p.set("feed", id);
    if (ticker) p.set("ticker", ticker);
    const s = p.toString();
    return s ? `/social?${s}` : "/social";
  };

  return (
    <>
      <nav aria-label="Floor feeds" className="no-scrollbar relative -mx-3 flex gap-1.5 overflow-x-auto px-3 sm:-mx-4 sm:px-4">
        {floorFeeds.map((f) => (
          <Link
            key={f.id}
            href={qs(f.id)}
            aria-current={feed === f.id ? "page" : undefined}
            className={cn(
              "relative inline-flex min-h-11 shrink-0 items-center rounded-full px-1 text-sm",
              "before:absolute before:inset-x-0 before:top-1/2 before:h-8 before:-translate-y-1/2 before:rounded-full before:border before:content-['']",
              feed === f.id ? "text-void before:border-magenta before:bg-magenta" : "text-steel before:border-gridline hover:text-ice",
            )}
          >
            <span className="relative px-2.5 font-medium">{f.label}</span>
          </Link>
        ))}
      </nav>

      {ticker ? (
        <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-steel">
          Showing posts about <span className="readout text-lg text-ice">{ticker}</span>
          <Link href={qs(feed)} className="inline-flex min-h-11 items-center text-signal hover:underline">
            <span aria-hidden="true">Clear</span>
            <span className="sr-only">Clear the {ticker} filter</span>
          </Link>
        </p>
      ) : null}

      {!ticker ? (
        <div className="mt-4 space-y-4">
          <HighScores weekly={floor.weekly} monthly={floor.monthly} />
          {lesson ? (
            <section aria-labelledby="lesson-title">
              <h2 id="lesson-title" className="mb-2 font-display text-lg font-semibold">Best lesson this week</h2>
              <PostCard post={lesson} author={users.get(lesson.authorId)!} now={floor.now} viewer={postViewerFor(floor.viewer, lesson, floor.source)} />
            </section>
          ) : null}
        </div>
      ) : null}

      <div className="mt-4 space-y-4">
        {feed === "following" && !floor.viewer.userId ? (
          <p className="rounded-panel border border-gridline bg-glass p-6 text-center text-steel">
            {floor.source === "db" ? "Sign in and follow traders whose lessons help you. Their posts land here." : "Following needs accounts, which aren't set up on this server yet."}
          </p>
        ) : posts.length === 0 ? (
          <p className="rounded-panel border border-gridline bg-glass p-6 text-center text-steel">
            {feed === "following" ? "Nobody you follow has posted yet. Follow traders whose lessons help you." : "No posts here yet. Post your first trade to start your record."}
          </p>
        ) : (
          posts
            .filter((p) => p.id !== lesson?.id || ticker)
            .map((p) => <PostCard key={p.id} post={p} author={users.get(p.authorId)!} now={floor.now} viewer={postViewerFor(floor.viewer, p, floor.source)} />)
        )}
      </div>
    </>
  );
}

export default function SocialPage({ searchParams }: PageProps<"/social">) {
  return (
    <div className="mx-auto max-w-2xl px-3 pt-4 sm:px-4">
      <header className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">{brand.floorName}</h1>
          <p className="mt-0.5 text-sm text-steel">Real trades, wins and losses, with feedback from people and the {brand.coachName}.</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <DemoBadge />
        </div>
      </header>
      <PostTradeButton />
      <Suspense
        fallback={
          <div className="mt-4 space-y-4">
            <Skeleton className="h-11" />
            <Skeleton className="h-60" />
            <Skeleton className="h-80" />
          </div>
        }
      >
        <Floor searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

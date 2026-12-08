import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { brand } from "@/config/brand";
import { floorFeeds } from "@/config/social";
import { getFloor } from "@/lib/data";
import { filterFloor, type FloorFeed } from "@/lib/social/rank";
import { cn } from "@/lib/utils/cn";
import { PostCard } from "@/components/social/trade-ticket";
import { HighScores } from "@/components/social/high-scores";
import { PlayerCard } from "@/components/profile/player-card";
import { DemoBadge } from "@/components/ui/badges";
import { Skeleton } from "@/components/ui/skeleton";
import { PostTradeButton } from "@/components/social/post-trade-button";

export const metadata: Metadata = { title: `${brand.floorName}: trades, lessons and feedback` };

async function Floor({ searchParams }: { searchParams: PageProps<"/social">["searchParams"] }) {
  const sp = await searchParams;
  const feedParam = typeof sp.feed === "string" ? sp.feed : "for_you";
  const feed = (floorFeeds.some((f) => f.id === feedParam) ? feedParam : "for_you") as FloorFeed;
  const handle = typeof sp.user === "string" ? sp.user : null;
  const floor = await getFloor();
  const users = new Map(floor.users.map((u) => [u.id, u]));
  const profile = handle ? floor.users.find((u) => u.handle === handle) : undefined;
  // Following: a demo follow list until accounts land.
  const following = ["u-01", "u-03", "u-08"];
  let posts = filterFloor(floor.posts, feed, floor.now, following);
  if (profile) posts = posts.filter((p) => p.authorId === profile.id);

  return (
    <>
      <nav aria-label="Floor feeds" className="no-scrollbar relative -mx-3 flex gap-1.5 overflow-x-auto px-3 sm:-mx-4 sm:px-4">
        {floorFeeds.map((f) => (
          <Link
            key={f.id}
            href={f.id === "for_you" ? "/social" : `/social?feed=${f.id}`}
            aria-current={feed === f.id && !profile ? "page" : undefined}
            className={cn(
              "relative inline-flex min-h-11 shrink-0 items-center rounded-full px-1 text-sm",
              "before:absolute before:inset-x-0 before:top-1/2 before:h-8 before:-translate-y-1/2 before:rounded-full before:border before:content-['']",
              feed === f.id && !profile ? "text-void before:border-magenta before:bg-magenta" : "text-steel before:border-gridline hover:text-ice",
            )}
          >
            <span className="relative px-2.5 font-medium">{f.label}</span>
          </Link>
        ))}
      </nav>

      {profile ? (
        <div className="mt-4">
          <PlayerCard user={profile} />
          <Link href="/social" className="mt-2 inline-flex min-h-11 items-center text-sm text-signal hover:underline">
            Back to the Floor
          </Link>
        </div>
      ) : (
        <div className="mt-4">
          <HighScores weekly={floor.weekly} monthly={floor.monthly} />
        </div>
      )}

      <div className="mt-4 space-y-4">
        {posts.length === 0 ? (
          <p className="rounded-panel border border-gridline bg-glass p-6 text-center text-steel">
            {feed === "following" ? "Nobody you follow has posted yet. Follow traders whose lessons help you." : "No posts here yet. Post your first trade to start your record."}
          </p>
        ) : (
          posts.map((p) => <PostCard key={p.id} post={p} author={users.get(p.authorId)!} now={floor.now} />)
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

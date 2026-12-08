import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { brand } from "@/config/brand";
import { loadProfile } from "@/lib/floor/read";
import { postViewerFor } from "@/lib/floor/view";
import { DemoBadge } from "@/components/ui/badges";
import { Skeleton } from "@/components/ui/skeleton";
import { PlayerCard } from "@/components/profile/player-card";
import { PostCard } from "@/components/social/trade-ticket";
import { FollowButton } from "@/components/social/follow-button";

export async function generateMetadata({ params }: PageProps<"/u/[handle]">): Promise<Metadata> {
  const { handle } = await params;
  return { title: `@${handle} on ${brand.floorName}` };
}

async function ProfileBody({ params }: { params: PageProps<"/u/[handle]">["params"] }) {
  const { handle } = await params;
  if (!/^[a-z0-9_]{3,20}$/i.test(handle)) notFound();
  const page = await loadProfile(handle.toLowerCase());
  if (!page) notFound();
  const { user, posts, viewer, source, now } = page;
  const isSelf = viewer.userId === user.id;
  return (
    <>
      <div className="mb-3 flex justify-end">{user.isSample !== false ? <DemoBadge /> : null}</div>
      <PlayerCard user={user} />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {isSelf ? (
          <Link href="/profile" className="inline-flex min-h-11 items-center text-sm text-signal hover:underline">
            Edit your profile
          </Link>
        ) : source === "db" ? (
          <FollowButton userId={user.id} handle={user.handle} following={viewer.following.includes(user.id)} />
        ) : null}
        <span className="text-sm text-steel">
          {user.followers} followers, {user.following} following
        </span>
      </div>
      <h2 className="mt-6 mb-3 font-display text-lg font-semibold">Posts</h2>
      <div className="space-y-4">
        {posts.length === 0 ? (
          <p className="rounded-panel border border-gridline bg-glass p-6 text-center text-steel">No posts yet.</p>
        ) : (
          posts.map((p) => <PostCard key={p.id} post={p} author={user} now={now} viewer={postViewerFor(viewer, p, source)} />)
        )}
      </div>
    </>
  );
}

export default function PublicProfilePage({ params }: PageProps<"/u/[handle]">) {
  return (
    <div className="mx-auto max-w-2xl px-3 pt-4 sm:px-4">
      <Suspense
        fallback={
          <div className="space-y-4" aria-busy="true" aria-label="Loading">
            <Skeleton className="h-48" />
            <Skeleton className="h-80" />
          </div>
        }
      >
        <ProfileBody params={params} />
      </Suspense>
    </div>
  );
}

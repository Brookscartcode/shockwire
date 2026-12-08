import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { brand } from "@/config/brand";
import { loadPost } from "@/lib/floor/read";
import { postViewerFor } from "@/lib/floor/view";
import { DemoBadge } from "@/components/ui/badges";
import { Skeleton } from "@/components/ui/skeleton";
import { PostCard } from "@/components/social/trade-ticket";
import { DebriefPanel } from "@/components/social/debrief-panel";
import { CommentThread } from "@/components/social/comment-thread";

export const metadata: Metadata = { title: `A post on ${brand.floorName}` };

async function PostBody({ params }: { params: PageProps<"/posts/[id]">["params"] }) {
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) notFound();
  const page = await loadPost(id);
  if (!page) notFound();
  const { post, now, viewer, source } = page;
  const users = new Map(page.users.map((u) => [u.id, u]));
  const author = users.get(post.authorId);
  if (!author) notFound();
  const v = postViewerFor(viewer, post, source);
  return (
    <div className="space-y-4">
      {post.isSample ? (
        <div className="flex justify-end">
          <DemoBadge />
        </div>
      ) : null}
      <PostCard post={post} author={author} now={now} viewer={v} linkToPost={false} hideDebrief={page.review !== null} />
      <DebriefPanel postId={post.id} review={page.review} isAuthor={v.isOwn} reviewsLeft={page.reviewsLeft} isTrade={post.type === "trade"} interactive={v.interactive} />
      <CommentThread
        postId={post.id}
        postAuthorId={post.authorId}
        isTrade={post.type === "trade"}
        initial={{ comments: page.comments, users: page.users, commentCount: post.commentCount }}
        now={now}
        viewerId={viewer.userId}
        interactive={v.interactive}
        disabled={post.status !== "published"}
      />
    </div>
  );
}

export default function PostPage({ params }: PageProps<"/posts/[id]">) {
  return (
    <div className="mx-auto max-w-2xl px-3 pt-4 sm:px-4">
      <Link href="/social" className="mb-2 inline-flex min-h-11 items-center text-sm text-signal hover:underline">
        Back to {brand.floorName}
      </Link>
      <Suspense
        fallback={
          <div className="space-y-4" aria-busy="true" aria-label="Loading">
            <Skeleton className="h-80" />
            <Skeleton className="h-40" />
          </div>
        }
      >
        <PostBody params={params} />
      </Suspense>
    </div>
  );
}

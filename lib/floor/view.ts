import type { Post } from "@/lib/types";
import type { PostViewer } from "@/components/social/trade-ticket";
import type { FloorViewer } from "./read";

/** The per-post viewer overlay for a PostCard. The Floor is read-only without a database. */
export function postViewerFor(viewer: FloorViewer, post: Post, source: "db" | "mock"): PostViewer {
  return {
    reaction: viewer.reactions[post.id] ?? null,
    pollVote: viewer.pollVotes[post.id] ?? null,
    isOwn: viewer.userId === post.authorId,
    interactive: source === "db",
  };
}

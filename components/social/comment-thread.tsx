"use client";

import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useState, type FormEvent } from "react";
import { floorAction, FloorRequestError, useFloorGate } from "@/lib/client/floor";
import type { Comment, UserProfile } from "@/lib/types";
import { cn } from "@/lib/utils/cn";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { inputClass } from "@/components/ui/field";
import { PixelAvatar } from "@/components/ui/pixel-avatar";
import { TimeAgo } from "@/components/ui/live";
import { useToast } from "@/components/ui/toast";
import { PostMenu } from "./post-menu";

interface Thread {
  comments: Comment[];
  users: UserProfile[];
  commentCount: number;
}

const statusNote: Record<Exclude<Comment["status"], "published">, string> = {
  review: "Only you can see this. It's waiting for a moderator.",
  blocked: "Only you can see this. It was blocked for breaking the Floor's rules.",
  removed: "Removed by a moderator.",
};

/** Live comments: an SSE stream pings on changes, and the thread refetches under the viewer's RLS. */
function useLiveThread(postId: string, initial: Thread, live: boolean) {
  const qc = useQueryClient();
  const key = ["floor-comments", postId];
  const query = useQuery({
    queryKey: key,
    initialData: initial,
    enabled: live,
    staleTime: Infinity,
    queryFn: async (): Promise<Thread> => {
      const res = await fetch(`/api/floor/comments?post=${encodeURIComponent(postId)}`, { cache: "no-store" });
      if (!res.ok) throw new Error("comments");
      return res.json();
    },
  });
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    if (!live) return;
    const es = new EventSource(`/api/floor/stream?post=${encodeURIComponent(postId)}`);
    const refresh = () => qc.invalidateQueries({ queryKey: ["floor-comments", postId] });
    es.addEventListener("ready", () => setConnected(true));
    es.addEventListener("comment", refresh);
    es.onerror = () => setConnected(false);
    return () => es.close();
  }, [live, postId, qc]);
  return { thread: query.data, connected, refresh: () => qc.invalidateQueries({ queryKey: key }) };
}

function CommentForm({
  postId,
  parentId,
  feedback,
  onDone,
  autoFocus,
}: {
  postId: string;
  parentId: string | null;
  feedback: boolean;
  onDone: () => void;
  autoFocus?: boolean;
}) {
  const id = useId();
  const toast = useToast();
  const gate = useFloorGate();
  const [body, setBody] = useState("");
  const [didWell, setDidWell] = useState("");
  const [doBetter, setDoBetter] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!gate("Sign up to comment and give feedback on trades.")) return;
    setBusy(true);
    setError(null);
    try {
      const res = await floorAction<{ status: string; message: string }>({
        type: "comment",
        postId,
        parentId,
        body,
        feedback: feedback ? { didWell: didWell || null, doBetter: doBetter || null } : null,
      });
      if (res.status === "blocked") {
        setError(res.message);
        return;
      }
      if (res.status !== "published") toast(res.message);
      setBody("");
      setDidWell("");
      setDoBetter("");
      onDone();
    } catch (err) {
      setError(err instanceof FloorRequestError ? err.message : "Your comment didn't send. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-2" noValidate>
      {feedback ? (
        <>
          <label htmlFor={`${id}-well`} className="block text-sm font-semibold">
            What they did well
          </label>
          <textarea id={`${id}-well`} value={didWell} onChange={(e) => setDidWell(e.target.value)} rows={2} maxLength={500} className={cn(inputClass, "py-2")} autoFocus={autoFocus} />
          <label htmlFor={`${id}-better`} className="block text-sm font-semibold">
            What they could do better
          </label>
          <textarea id={`${id}-better`} value={doBetter} onChange={(e) => setDoBetter(e.target.value)} rows={2} maxLength={500} className={cn(inputClass, "py-2")} />
        </>
      ) : (
        <>
          <label htmlFor={`${id}-body`} className="sr-only">
            {parentId ? "Your reply" : "Your comment"}
          </label>
          <textarea
            id={`${id}-body`}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={2}
            maxLength={1000}
            placeholder={parentId ? "Reply…" : "Add a comment…"}
            className={cn(inputClass, "py-2")}
            autoFocus={autoFocus}
          />
        </>
      )}
      {error ? (
        <p role="alert" className="rounded-panel border border-sunset/60 bg-sunset/10 px-3 py-2 text-sm text-ice">
          {error}
        </p>
      ) : null}
      <Button type="submit" size="sm" variant={feedback ? "people" : "primary"} disabled={busy}>
        {busy ? "Sending…" : feedback ? "Send feedback" : parentId ? "Reply" : "Comment"}
      </Button>
    </form>
  );
}

function CommentItem({
  c,
  users,
  replies,
  now,
  viewerId,
  postAuthorId,
  interactive,
  onChange,
}: {
  c: Comment;
  users: Map<string, UserProfile>;
  replies: Comment[];
  now: number;
  viewerId: string | null;
  postAuthorId: string;
  interactive: boolean;
  onChange: () => void;
}) {
  const toast = useToast();
  const gate = useFloorGate();
  const [replying, setReplying] = useState(false);
  const [override, setHelpful] = useState<boolean | null>(null);
  const helpful = override ?? c.helpful;
  const u = users.get(c.authorId);
  const isPostAuthor = viewerId === postAuthorId;

  const toggleHelpful = async () => {
    const next = !helpful;
    setHelpful(next);
    try {
      await floorAction({ type: "markHelpful", commentId: c.id, helpful: next });
    } catch (err) {
      setHelpful(!next);
      toast(err instanceof FloorRequestError ? err.message : "That didn't save.");
    }
  };

  return (
    <li id={`comment-${c.id}`} className="scroll-mt-24">
      <div className={cn("rounded-panel border bg-glass p-3", c.isFeedback ? "border-magenta/40" : "border-gridline")}>
        {c.status !== "published" ? <p className="mb-2 text-xs text-amber">{statusNote[c.status]}</p> : null}
        <div className="flex items-start gap-2">
          <PixelAvatar seed={u?.avatar ?? c.authorId} size={28} />
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-x-2 text-sm">
              {u?.handle ? (
                <Link href={`/u/${u.handle}`} className="font-semibold text-magenta hover:underline">
                  @{u.handle}
                </Link>
              ) : (
                <span className="font-semibold text-steel">A trader</span>
              )}
              <TimeAgo iso={c.createdAt} initialNow={now} className="text-xs text-steel" />
              {c.isFeedback ? <Chip tone="magenta">Feedback</Chip> : null}
              {helpful ? <Chip tone="signal">Marked helpful</Chip> : null}
            </p>
            {c.isFeedback ? (
              <dl className="mt-1 space-y-1 text-sm">
                {c.didWell ? (
                  <div>
                    <dt className="inline font-semibold">Did well: </dt>
                    <dd className="inline">{c.didWell}</dd>
                  </div>
                ) : null}
                {c.doBetter ? (
                  <div>
                    <dt className="inline font-semibold">Could do better: </dt>
                    <dd className="inline">{c.doBetter}</dd>
                  </div>
                ) : null}
              </dl>
            ) : null}
            {c.body ? <p className="mt-1 whitespace-pre-line text-sm">{c.body}</p> : null}
          </div>
          {interactive && c.status !== "removed" ? (
            <PostMenu targetType="comment" targetId={c.id} isOwn={viewerId === c.authorId} label={`More actions for the comment from @${u?.handle ?? "a trader"}`} onDeleted={onChange} />
          ) : null}
        </div>
        {interactive && c.status === "published" ? (
          <div className="mt-1 flex flex-wrap gap-1">
            {!c.parentId ? (
              <Button
                size="sm"
                variant="ghost"
                aria-expanded={replying}
                onClick={() => {
                  if (gate("Sign up to reply.")) setReplying(!replying);
                }}
              >
                Reply
              </Button>
            ) : null}
            {isPostAuthor && c.isFeedback && c.authorId !== viewerId ? (
              <Button size="sm" variant="ghost" aria-pressed={helpful} onClick={toggleHelpful}>
                {helpful ? "Unmark helpful" : "Mark helpful"}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
      {replies.length || replying ? (
        <ul className="mt-2 space-y-2 border-l border-gridline pl-3 sm:pl-5">
          {replies.map((r) => (
            <CommentItem key={r.id} c={r} users={users} replies={[]} now={now} viewerId={viewerId} postAuthorId={postAuthorId} interactive={interactive} onChange={onChange} />
          ))}
          {replying ? (
            <li>
              <CommentForm
                postId={c.postId}
                parentId={c.id}
                feedback={false}
                autoFocus
                onDone={() => {
                  setReplying(false);
                  onChange();
                }}
              />
            </li>
          ) : null}
        </ul>
      ) : null}
    </li>
  );
}

export function CommentThread({
  postId,
  postAuthorId,
  isTrade,
  initial,
  now,
  viewerId,
  interactive,
  disabled,
}: {
  postId: string;
  postAuthorId: string;
  isTrade: boolean;
  initial: Thread;
  now: number;
  viewerId: string | null;
  interactive: boolean;
  disabled: boolean;
}) {
  const { thread, connected, refresh } = useLiveThread(postId, initial, interactive);
  const [mode, setMode] = useState<"comment" | "feedback">("comment");
  const users = new Map(thread.users.map((u) => [u.id, u]));
  const top = thread.comments.filter((c) => !c.parentId);
  const replies = (id: string) => thread.comments.filter((c) => c.parentId === id);
  const canFeedback = isTrade && viewerId !== postAuthorId;

  return (
    <section id="comments" aria-labelledby="comments-title" className="scroll-mt-24">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="comments-title" className="font-display text-lg font-semibold">
          Comments <span className="text-steel">({thread.commentCount})</span>
        </h2>
        {interactive ? (
          <span className="flex items-center gap-1.5 text-xs text-steel" aria-live="polite">
            <span aria-hidden="true" className={cn("size-2 rounded-full", connected ? "bg-signal" : "bg-steel")} />
            {connected ? "Live" : "Connecting…"}
          </span>
        ) : null}
      </div>

      {interactive && !disabled ? (
        <div className="mb-4 space-y-2 rounded-panel border border-gridline bg-glass p-3">
          {canFeedback ? (
            <div role="group" aria-label="What to post" className="flex gap-1">
              <Button size="sm" variant={mode === "comment" ? "secondary" : "ghost"} aria-pressed={mode === "comment"} onClick={() => setMode("comment")}>
                Comment
              </Button>
              <Button size="sm" variant={mode === "feedback" ? "secondary" : "ghost"} aria-pressed={mode === "feedback"} onClick={() => setMode("feedback")}>
                Give feedback
              </Button>
            </div>
          ) : null}
          <CommentForm key={mode} postId={postId} parentId={null} feedback={canFeedback && mode === "feedback"} onDone={refresh} />
        </div>
      ) : !interactive ? (
        <p className="mb-4 text-sm text-steel">Commenting needs accounts, which aren&apos;t set up on this server.</p>
      ) : null}

      {top.length === 0 ? (
        <p className="rounded-panel border border-gridline bg-glass p-4 text-center text-sm text-steel">No comments yet. Be the first to give useful feedback.</p>
      ) : (
        <ul className="space-y-3">
          {top.map((c) => (
            <CommentItem key={c.id} c={c} users={users} replies={replies(c.id)} now={now} viewerId={viewerId} postAuthorId={postAuthorId} interactive={interactive} onChange={refresh} />
          ))}
        </ul>
      )}
    </section>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { reactions, type ReactionId } from "@/config/social";
import { floorAction, FloorRequestError, useFloorGate } from "@/lib/client/floor";
import { cn } from "@/lib/utils/cn";
import { useToast } from "@/components/ui/toast";
import { PixelIcon } from "@/components/icons/pixel";
import { RollingNumber } from "@/components/ui/rolling-number";

/** Reactions (one per person, tap again to remove) and the comment count, which opens the post. */
export function PostActions({
  postId,
  reactions: counts,
  mine: initialMine,
  comments,
  helpful,
  href,
  disabled = false,
}: {
  postId: string;
  reactions: Partial<Record<ReactionId, number>>;
  mine: ReactionId | null;
  comments: number;
  helpful: number;
  href: string | null;
  disabled?: boolean;
}) {
  const gate = useFloorGate();
  const toast = useToast();
  // Counts from the server include the viewer's own reaction; track the delta from what it said.
  const [mine, setMine] = useState<ReactionId | null>(initialMine);
  const [busy, setBusy] = useState(false);
  // The reaction just added gets one pop; cleared when its animation ends.
  const [popped, setPopped] = useState<ReactionId | null>(null);
  const count = (id: ReactionId) => (counts[id] ?? 0) - (initialMine === id ? 1 : 0) + (mine === id ? 1 : 0);
  const shown = reactions.filter((r) => count(r.id) > 0 || mine === r.id);
  const hidden = reactions.filter((r) => !shown.includes(r));

  const react = async (id: ReactionId) => {
    if (disabled || busy || !gate("Sign up to react and join the conversation on the Floor.")) return;
    const prev = mine;
    const next = mine === id ? null : id;
    setMine(next);
    setPopped(next);
    setBusy(true);
    try {
      await floorAction({ type: "react", postId, kind: next });
    } catch (e) {
      setMine(prev);
      toast(e instanceof FloorRequestError ? e.message : "That reaction didn't save. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const commentLabel = `${comments} ${comments === 1 ? "comment" : "comments"}${helpful > 0 ? `, ${helpful} marked helpful` : ""}`;
  const commentInner = (
    <>
      <PixelIcon name="comment" size={16} />
      {comments}
      {helpful > 0 ? <span className="text-steel">({helpful} helpful)</span> : null}
    </>
  );

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {[...shown, ...hidden.slice(0, Math.max(0, 3 - shown.length))].map((r) => {
        const n = count(r.id);
        return (
          <button
            key={r.id}
            type="button"
            aria-pressed={mine === r.id}
            disabled={disabled}
            onClick={() => react(r.id)}
            onAnimationEnd={() => setPopped(null)}
            className={cn(
              "press inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs disabled:opacity-60",
              popped === r.id && mine === r.id && "pop",
              mine === r.id ? "border-magenta bg-magenta/15 text-magenta" : "border-gridline text-steel hover:text-ice",
            )}
          >
            {r.label}
            {n > 0 ? <RollingNumber value={String(n)} /> : null}
          </button>
        );
      })}
      {href ? (
        <Link href={href} aria-label={commentLabel} className="ml-auto inline-flex min-h-9 items-center gap-1.5 rounded-panel px-2 text-xs text-magenta hover:bg-glass-raised">
          {commentInner}
        </Link>
      ) : (
        <span aria-label={commentLabel} className="ml-auto inline-flex min-h-9 items-center gap-1.5 px-2 text-xs text-magenta">
          {commentInner}
        </span>
      )}
    </div>
  );
}

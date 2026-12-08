"use client";

import { reactions, type ReactionId } from "@/config/social";
import { guestStore } from "@/lib/client/store";
import { cn } from "@/lib/utils/cn";
import { useToast } from "@/components/ui/toast";
import { PixelIcon } from "@/components/icons/pixel";

export function PostActions({
  postId,
  reactions: counts,
  comments,
  helpful,
}: {
  postId: string;
  reactions: Partial<Record<ReactionId, number>>;
  comments: number;
  helpful: number;
}) {
  const [guest, setGuest] = guestStore.useStore();
  const toast = useToast();
  const mine = guest.reactions[postId] as ReactionId | undefined;
  const shown = reactions.filter((r) => (counts[r.id] ?? 0) > 0 || mine === r.id);
  const hidden = reactions.filter((r) => !shown.includes(r));

  const react = (id: ReactionId) => {
    const next = { ...guest.reactions };
    if (mine === id) delete next[postId];
    else next[postId] = id;
    setGuest({ reactions: next });
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {[...shown, ...hidden.slice(0, Math.max(0, 3 - shown.length))].map((r) => {
        const n = (counts[r.id] ?? 0) + (mine === r.id ? 1 : 0);
        return (
          <button
            key={r.id}
            type="button"
            aria-pressed={mine === r.id}
            onClick={() => react(r.id)}
            className={cn(
              "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs",
              mine === r.id ? "border-magenta bg-magenta/15 text-magenta" : "border-gridline text-steel hover:text-ice",
            )}
          >
            {r.label}
            {n > 0 ? <span className="tabular-nums">{n}</span> : null}
          </button>
        );
      })}
      <button
        type="button"
        onClick={() => toast("Sign-up isn't connected in this demo yet. Comments open in the next update.")}
        className="ml-auto inline-flex min-h-9 items-center gap-1.5 rounded-panel px-2 text-xs text-magenta hover:bg-glass-raised"
        aria-label={`${comments} comments, ${helpful} marked helpful`}
      >
        <PixelIcon name="comment" size={16} />
        {comments}
        {helpful > 0 ? <span className="text-steel">({helpful} helpful)</span> : null}
      </button>
    </div>
  );
}

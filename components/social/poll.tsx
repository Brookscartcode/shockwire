"use client";

import { useState } from "react";
import type { Post } from "@/lib/types";
import { floorAction, FloorRequestError, useFloorGate } from "@/lib/client/floor";
import { cn } from "@/lib/utils/cn";
import { useToast } from "@/components/ui/toast";

/** A poll: options to vote on, then the split once you've voted (or if you can't vote here). */
export function Poll({ postId, poll, myVote, readOnly }: { postId: string; poll: NonNullable<Post["poll"]>; myVote: string | null; readOnly: boolean }) {
  const gate = useFloorGate();
  const toast = useToast();
  const [vote, setVote] = useState<string | null>(myVote);
  const [busy, setBusy] = useState(false);
  const options = poll.options.map((o) => ({ ...o, votes: o.votes + (vote === o.id && myVote !== o.id ? 1 : 0) }));
  const total = options.reduce((s, o) => s + o.votes, 0);
  const max = Math.max(...options.map((o) => o.votes));
  const showResults = vote !== null || readOnly;

  const cast = async (optionId: string) => {
    if (busy || !gate("Sign up to vote in polls on the Floor.")) return;
    setVote(optionId);
    setBusy(true);
    try {
      await floorAction({ type: "pollVote", postId, optionId });
    } catch (e) {
      if (!(e instanceof FloorRequestError && e.status === 409)) setVote(null);
      toast(e instanceof FloorRequestError ? e.message : "Your vote didn't save. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <p id={`poll-${postId}`} className="mb-2 text-sm font-semibold">
        {poll.question}
      </p>
      {showResults ? (
        <ul className="space-y-1.5" aria-labelledby={`poll-${postId}`}>
          {options.map((o) => {
            const pct = total ? Math.round((o.votes / total) * 100) : 0;
            return (
              <li key={o.id} className={cn("relative overflow-hidden rounded-panel border px-3 py-2 text-sm", vote === o.id ? "border-magenta" : "border-gridline")}>
                <span aria-hidden="true" className={cn("absolute inset-y-0 left-0", o.votes === max ? "bg-magenta/25" : "bg-glass-raised")} style={{ width: `${pct}%` }} />
                <span className="relative flex justify-between gap-2">
                  <span>
                    {o.label}
                    {vote === o.id ? <span className="ml-2 text-xs text-magenta">Your vote</span> : null}
                  </span>
                  <span className="tabular-nums text-steel">{pct}%</span>
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <div role="group" aria-labelledby={`poll-${postId}`} className="space-y-1.5">
          {options.map((o) => (
            <button
              key={o.id}
              type="button"
              disabled={busy}
              onClick={() => cast(o.id)}
              className="flex min-h-11 w-full items-center rounded-panel border border-gridline px-3 text-left text-sm hover:border-magenta"
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
      <p className="mt-1 text-xs text-steel">
        {total.toLocaleString("en-US")} {total === 1 ? "vote" : "votes"}
        {showResults ? null : ". Vote to see the split."}
      </p>
    </div>
  );
}

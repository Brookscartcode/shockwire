"use client";

import type { PredictionQuestion } from "@/lib/types";
import { useUserState } from "@/lib/client/account";
import { cn } from "@/lib/utils/cn";
import { shortDate } from "@/lib/utils/format";

/** Price-only prediction. No money, no prizes: correct calls earn XP. */
export function PredictionCard({ prediction }: { prediction: PredictionQuestion }) {
  const [guest, setGuest, { requireAccount }] = useUserState();
  const vote = guest.votes[prediction.id];
  const yes = vote ? Math.round((prediction.yesPct * prediction.votes + (vote === "yes" ? 100 : 0)) / (prediction.votes + 1)) : prediction.yesPct;

  return (
    <section aria-label="Prediction" className="rounded-panel border border-signal/40 bg-glass p-3">
      <p className="text-xs text-steel">Prediction. Resolves {shortDate(prediction.resolvesAt)} from price data.</p>
      <p className="mt-1 text-sm font-semibold">{prediction.question}</p>
      {vote ? (
        <div className="mt-2">
          <div className="flex h-7 overflow-hidden rounded-panel text-xs font-semibold" role="img" aria-label={`${yes}% say yes, ${100 - yes}% say no`}>
            <span className="flex items-center bg-signal pl-2 text-void" style={{ width: `${yes}%` }}>Yes {yes}%</span>
            <span className="flex flex-1 items-center justify-end bg-glass-raised pr-2 text-ice">No {100 - yes}%</span>
          </div>
          <p className="mt-1 text-xs text-steel">
            You said {vote}. {(prediction.votes + 1).toLocaleString("en-US")} votes. Correct calls earn XP.
          </p>
        </div>
      ) : (
        <div className="mt-2 grid grid-cols-2 gap-2">
          {(["yes", "no"] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => {
                setGuest({ votes: { ...guest.votes, [prediction.id]: v } });
                requireAccount("vote", "Vote saved on this device. Create a free account so correct calls earn XP.");
              }}
              className={cn("min-h-11 rounded-panel border border-steel text-sm font-semibold capitalize hover:bg-glass-raised")}
            >
              {v === "yes" ? "Yes" : "No"}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

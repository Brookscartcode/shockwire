"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { brand } from "@/config/brand";
import { coachTagLabels, coachVerdicts } from "@/config/ai";
import { floorAction, FloorRequestError } from "@/lib/client/floor";
import type { StoredReview } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { useToast } from "@/components/ui/toast";
import { useUpgrade } from "@/lib/client/billing";

const verdictLabel = Object.fromEntries(coachVerdicts.map((v) => [v.id, v.label])) as Record<string, string>;

function List({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <h3 className="text-sm font-semibold">{title}</h3>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-steel">
        {items.map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The full AI Coach debrief on a trade's page (BUILD_PROMPT 10.3). The author can request one
 * (counted against their plan) and choose whether it's public.
 */
export function DebriefPanel({
  postId,
  review,
  isAuthor,
  reviewsLeft,
  isTrade,
  interactive,
}: {
  postId: string;
  review: StoredReview | null;
  isAuthor: boolean;
  reviewsLeft: number | null;
  isTrade: boolean;
  interactive: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { openUpgrade } = useUpgrade();

  if (!isTrade) return null;
  if (!review && !(isAuthor && interactive)) return null;

  const request = async () => {
    setBusy(true);
    setError(null);
    try {
      await floorAction({ type: "requestReview", postId });
      router.refresh();
    } catch (err) {
      if (err instanceof FloorRequestError && err.status === 402) openUpgrade("aiReviews");
      setError(err instanceof FloorRequestError ? err.message : "The review didn't run. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const setVisibility = async (visibility: "public" | "private") => {
    setBusy(true);
    try {
      await floorAction({ type: "reviewVisibility", postId, visibility });
      toast(visibility === "public" ? "Your debrief is public." : "Your debrief is private.");
      router.refresh();
    } catch (err) {
      toast(err instanceof FloorRequestError ? err.message : "That didn't save. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="debrief-title" className="rounded-panel border border-signal/40 bg-glass">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gridline px-4 py-3">
        <h2 id="debrief-title" className="font-display text-lg font-semibold text-signal">
          {brand.coachName} debrief
        </h2>
        {review ? <span className="rounded-full border border-signal/50 px-2 text-xs text-signal">{verdictLabel[review.review.verdict]}</span> : null}
      </div>
      {review ? (
        <div className="space-y-4 p-4">
          <div>
            <p className="font-semibold">{review.review.headline}</p>
            <p className="mt-1 text-sm text-steel">
              <span className="text-ice">Lesson: </span>
              {review.review.lesson}
            </p>
          </div>
          <List title="What went right" items={review.review.wentRight} />
          <List title="What to improve" items={review.review.toImprove} />
          <div>
            <h3 className="text-sm font-semibold">Risk check</h3>
            <dl className="mt-1 space-y-1 text-sm">
              <div>
                <dt className="inline text-ice">Sizing: </dt>
                <dd className="inline text-steel">{review.review.riskCheck.sizing}</dd>
              </div>
              <div>
                <dt className="inline text-ice">Exit plan: </dt>
                <dd className="inline text-steel">{review.review.riskCheck.exitPlan}</dd>
              </div>
              <div>
                <dt className="inline text-ice">Concentration: </dt>
                <dd className="inline text-steel">{review.review.riskCheck.concentration}</dd>
              </div>
            </dl>
          </div>
          <List title="What the news did" items={review.review.eventContext.map((e) => e.note)} />
          {review.review.tags.length ? (
            <ul aria-label="Tags" className="flex flex-wrap gap-1.5">
              {review.review.tags.map((t) => (
                <li key={t}>
                  <Chip>{coachTagLabels[t as keyof typeof coachTagLabels] ?? t}</Chip>
                </li>
              ))}
            </ul>
          ) : null}
          <p className="text-[11px] text-steel">
            {review.isCanned ? "Rule-based review: the AI Coach isn't connected on this server, so this comes from fixed rules. " : null}
            {brand.aiFooter}
          </p>
          {isAuthor && interactive ? (
            <div className="flex flex-wrap items-center gap-2 border-t border-gridline pt-3">
              <span className="text-sm text-steel">{review.visibility === "public" ? "Everyone can see this debrief." : "Only you can see this debrief."}</span>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => setVisibility(review.visibility === "public" ? "private" : "public")}>
                {review.visibility === "public" ? "Make private" : "Make public"}
              </Button>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="space-y-3 p-4">
          <p className="text-sm text-steel">
            Get a debrief on this trade: what went right, what to improve, and what the news did. It&apos;s private until you publish it.
          </p>
          {error ? (
            <p role="alert" className="rounded-panel border border-sunset/60 bg-sunset/10 px-3 py-2 text-sm text-ice">
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary" onClick={request} disabled={busy}>
              {busy ? "Reviewing…" : "Get AI review"}
            </Button>
            {reviewsLeft !== null ? (
              <span className="text-sm text-steel">
                {reviewsLeft} {reviewsLeft === 1 ? "review" : "reviews"} left this month
              </span>
            ) : null}
          </div>
        </div>
      )}
    </section>
  );
}

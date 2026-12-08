"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { categories, regions } from "@/config/feed";
import { motionTiming } from "@/config/theme";
import type { FeedExtras } from "@/lib/data";
import type { MarketEvent } from "@/lib/types";
import { hasPlayed, markPlayed, useReducedMotion } from "@/lib/client/store";
import { cn } from "@/lib/utils/cn";
import { formatPct } from "@/lib/utils/format";
import { countryName } from "@/lib/utils/geo";
import { StatusBadge, DemoBadge } from "@/components/ui/badges";
import { Chip } from "@/components/ui/chip";
import { ImpactMeter } from "@/components/ui/impact-meter";
import { TimeAgo } from "@/components/ui/live";
import { TickerChip } from "@/components/ui/ticker-chip";
import { ReactionChart } from "./reaction-chart";
import { ActionRail } from "./action-rail";
import { PredictionCard } from "./prediction";

const categoryLabel = Object.fromEntries(categories.map((c) => [c.id, c.label]));
const regionLabel = Object.fromEntries(regions.map((r) => [r.id, r.label]));

/**
 * One event as a full-screen "transmission". When it becomes active for the first time this session,
 * the headline types on word by word, the meter charges and ripple chips count up.
 */
export function EventCard({
  event,
  extras,
  active,
  now,
  archive,
}: {
  event: MarketEvent;
  extras: FeedExtras | undefined;
  active: boolean;
  now: number;
  archive?: boolean;
}) {
  const reduced = useReducedMotion();
  const [phase, setPhase] = useState<"idle" | "playing" | "done">("idle");
  const words = event.title.split(" ");
  const [shownWords, setShownWords] = useState(words.length);
  const started = useRef(false);

  useEffect(() => {
    if (!active || started.current) return;
    started.current = true;
    if (reduced || hasPlayed(event.id)) {
      // Already played this session (or reduced motion): show the final state instantly.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPhase("done");
      return;
    }
    markPlayed(event.id);
    setPhase("playing");
    setShownWords(0);
    const step = Math.max(18, Math.floor(motionTiming.headlineMs / words.length));
    let n = 0;
    const id = window.setInterval(() => {
      n++;
      setShownWords(n);
      if (n >= words.length) {
        window.clearInterval(id);
        setPhase("done");
      }
    }, step);
    return () => window.clearInterval(id);
  }, [active, reduced, event.id, words.length]);

  const playing = phase === "playing";
  const headlineDone = shownWords >= words.length;
  const human = event.humanImpactNote;
  const isConflict = event.category === "conflict";

  return (
    <article
      aria-labelledby={`h-${event.id}`}
      className="relative flex h-full flex-col gap-3 overflow-hidden px-4 pb-4 pt-3 sm:px-6"
    >
      {/* 1. Status strip */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs">
        <Chip tone={isConflict ? "neutral" : "signal"}>{categoryLabel[event.category]}</Chip>
        <span className="inline-flex items-center gap-1 text-steel" title={event.countries.map(countryName).join(", ") || regionLabel[event.region]}>
          <span className="readout rounded-[1px] border border-gridline px-1 text-sm leading-4 text-ice">
            {event.countries[0] ?? "GL"}
          </span>
          {regionLabel[event.region]}
        </span>
        <TimeAgo iso={event.occurredAt} initialNow={now} className="text-steel" />
        <span className="ml-auto flex items-center gap-1.5">
          {archive ? <Chip>From the archive</Chip> : <StatusBadge status={event.status} confirmed={event.baseStatus === "confirmed"} />}
          <DemoBadge />
        </span>
      </div>

      {/* 2. Headline with the transmission reveal */}
      <h2 id={`h-${event.id}`} className="headline-event">
        <Link href={`/events/${event.slug}`} className="hover:text-signal">
          <span className="sr-only">{event.title}</span>
          <span aria-hidden="true">
            {words.map((w, i) => (
              <span key={i} className={cn("transition-opacity duration-75", i < shownWords ? "opacity-100" : "opacity-0")}>
                {w}{" "}
              </span>
            ))}
            {playing && !headlineDone ? <span className="ml-0.5 inline-block h-[0.8em] w-[0.45em] translate-y-[0.08em] bg-signal" /> : null}
          </span>
        </Link>
      </h2>

      {/* 3. Summary and why it matters */}
      <div className="measure space-y-1.5 text-[15px] leading-snug">
        <p className="line-clamp-3 text-ice/90">{event.summary}</p>
        <p className="line-clamp-2 text-steel">
          <span className="font-semibold text-ice">Why it matters for markets: </span>
          {event.whyItMatters}
        </p>
        {human ? <p className="text-xs text-steel">{human}</p> : null}
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3 pr-14">
      {/* 4. Impact meter */}
      <ImpactMeter predicted={event.severityPredicted} measured={event.severityMeasured} charge={playing} />

      {/* 5. Market ripple */}
      <section aria-label="Market ripple">
        <ul className="no-scrollbar relative -ml-4 flex gap-2 overflow-x-auto pl-4 sm:-ml-6 sm:pl-6">
          {event.tickers.map((t) => (
            <li key={t.symbol} className="shrink-0">
              <TickerChip symbol={t.symbol} movePct={t.movePct} countUp={playing} size="sm" />
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-auto space-y-3">
        {/* Prediction (prices only) or 6. reaction chart */}
        {event.prediction && !archive ? (
          <PredictionCard prediction={event.prediction} />
        ) : extras?.reaction ? (
          <ReactionChart {...extras.reaction} movePct={event.tickers[0]?.movePct ?? 0} />
        ) : null}

        {/* 7. Last time this happened */}
        {extras?.analog ? (
          <Link
            href={`/events/${extras.analog.slug}`}
            className="flex min-h-11 items-center justify-between gap-3 rounded-panel border border-gridline bg-glass px-3 py-2 hover:bg-glass-raised"
          >
            <span className="min-w-0">
              <span className="block text-xs text-steel">Last time this happened</span>
              <span className="block truncate text-sm">{extras.analog.title}</span>
            </span>
            <span className="shrink-0 text-right text-sm">
              <span className="readout block text-base leading-none text-steel">{extras.analog.symbol}</span>
              <span className={extras.analog.movePct >= 0 ? "text-up" : "text-down"}>
                {extras.analog.movePct >= 0 ? "▲" : "▼"}
                {formatPct(extras.analog.movePct, 1)}
              </span>
            </span>
          </Link>
        ) : null}

        {/* 8. Sources */}
        <p className="text-xs text-steel">
          {event.sources.length} {event.sources.length === 1 ? "source" : "sources"}:{" "}
          {event.sources.slice(0, 3).map((s, i) => (
            <span key={s.url}>
              {i > 0 ? ", " : ""}
              <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-ice underline decoration-gridline underline-offset-2 hover:decoration-signal">
                {s.name}
              </a>
            </span>
          ))}
          {event.sources.length > 3 ? `, and ${event.sources.length - 3} more` : ""}
        </p>
      </div>
      </div>

      <ActionRail event={event} />
    </article>
  );
}

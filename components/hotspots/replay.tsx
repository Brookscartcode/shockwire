"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { replay as cfg } from "@/config/feed";
import { useReducedMotion } from "@/lib/client/store";
import { cn } from "@/lib/utils/cn";
import { Move } from "@/components/ui/move";

interface ReplayEvent {
  id: string;
  slug: string;
  title: string;
  hotspotId: string | null;
  occurredAt: string;
  tickers: { symbol: string; movePct: number }[];
}

const HOUR = 3_600_000;

/**
 * Replays the last week on the map: drag the scrubber (or press Play) and hotspots light up as their
 * events land. `onActive` gets the set of hotspots with an event at or before the scrubbed time, or
 * null when the scrubber is at "now".
 */
export function HotspotsReplay({ events, now, onActive }: { events: ReplayEvent[]; now: number; onActive: (ids: Set<string> | null) => void }) {
  const start = now - cfg.days * 24 * HOUR;
  const steps = cfg.days * 24;
  const [step, setStep] = useState(steps);
  const [playing, setPlaying] = useState(false);
  const reduced = useReducedMotion();
  const timer = useRef<number | undefined>(undefined);
  const inWindow = events.filter((e) => Date.parse(e.occurredAt) >= start).sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt));
  const t = start + step * HOUR;
  const landed = inWindow.filter((e) => Date.parse(e.occurredAt) <= t);
  const latest = landed.slice(-3).reverse();

  useEffect(() => {
    onActive(step >= steps ? null : new Set(landed.map((e) => e.hotspotId).filter((x): x is string => !!x)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  useEffect(() => {
    if (!playing) return;
    // Reduced motion: jump a day at a time instead of sweeping hour by hour.
    const by = reduced ? 24 : cfg.hoursPerTick;
    timer.current = window.setInterval(() => {
      setStep((s) => {
        const next = Math.min(steps, s + by);
        if (next >= steps) setPlaying(false);
        return next;
      });
    }, reduced ? 700 : cfg.tickMs);
    return () => window.clearInterval(timer.current);
  }, [playing, reduced, steps]);

  const play = () => {
    if (step >= steps) setStep(0);
    setPlaying((p) => !p);
  };
  const label = step >= steps ? "Now" : new Date(t).toLocaleString("en-US", { weekday: "short", hour: "numeric", timeZone: "UTC" }) + " UTC";

  return (
    <section aria-labelledby="replay-title" className="mx-3 mt-3 rounded-panel border border-gridline bg-glass p-3 sm:mx-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="replay-title" className="text-sm font-semibold">Replay the week</h2>
        <span className="text-xs text-steel">
          <span className="tabular-nums text-ice">{landed.length}</span> of {inWindow.length} events by <span className="text-ice">{label}</span>
        </span>
      </div>
      <div className="mt-2 flex items-center gap-3">
        <button type="button" onClick={play} className="press min-h-11 shrink-0 rounded-panel border border-steel px-4 text-sm hover:bg-glass-raised" aria-pressed={playing}>
          {playing ? "Pause" : step >= steps ? "Play week" : "Play"}
        </button>
        <div className="relative flex-1">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-1/2 h-4 -translate-y-1/2">
            {inWindow.map((e) => {
              const left = ((Date.parse(e.occurredAt) - start) / (now - start)) * 100;
              return (
                <span
                  key={e.id}
                  className={cn("absolute top-0 h-4 w-0.5 -translate-x-1/2 rounded-full", Date.parse(e.occurredAt) <= t ? "bg-signal" : "bg-gridline")}
                  style={{ left: `${left}%` }}
                />
              );
            })}
          </div>
          <label htmlFor="replay-range" className="sr-only">Replay time</label>
          <input
            id="replay-range"
            type="range"
            min={0}
            max={steps}
            value={step}
            onChange={(e) => {
              setPlaying(false);
              setStep(Number(e.target.value));
            }}
            aria-valuetext={label}
            className="relative h-11 w-full cursor-pointer accent-[var(--signal)]"
          />
        </div>
      </div>
      {step < steps && latest.length ? (
        <ul className="mt-2 space-y-1" aria-live="polite">
          {latest.map((e) => (
            <li key={e.id} className="flex items-baseline justify-between gap-3 text-sm">
              <Link href={`/events/${e.slug}`} className="truncate hover:text-signal">{e.title.replace(/^Sample archive:\s*/, "")}</Link>
              {e.tickers[0] ? (
                <span className="inline-flex shrink-0 items-baseline gap-1 text-xs">
                  <span className="readout text-sm">{e.tickers[0].symbol}</span> <Move value={e.tickers[0].movePct} />
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

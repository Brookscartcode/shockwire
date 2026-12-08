"use client";

import Link from "next/link";
import { brand } from "@/config/brand";
import type { FeedSnapshot, RadarData } from "@/lib/data";
import type { MarketEvent } from "@/lib/types";
import { formatPct, formatPrice } from "@/lib/utils/format";
import { Move } from "@/components/ui/move";
import { DemoBadge } from "@/components/ui/badges";
import { ButtonLink } from "@/components/ui/button";
import { RadarMap } from "@/components/map/radar-map";

/** Card zero: first visit gets the radar and the promise; returning visitors get what changed. */
export function CardZero({
  radar,
  returning,
  newCount,
  watchCount,
}: {
  radar: RadarData;
  returning: boolean;
  newCount: number;
  watchCount: number;
}) {
  return (
    <section aria-labelledby="card-zero" className="dot-field relative flex h-full flex-col justify-between overflow-hidden px-4 pb-6 pt-4 sm:px-6">
      <div className="flex justify-end">
        <DemoBadge />
      </div>
      <div className="flex flex-1 items-center">
        <RadarMap data={radar} className="-mx-2 w-full" />
      </div>
      <div className="space-y-3">
        {returning ? (
          <>
            <h2 id="card-zero" className="font-display text-2xl font-bold leading-tight">
              Since you were last here
            </h2>
            <p className="text-lg">
              <span className="readout text-3xl text-signal">{newCount}</span> new events,{" "}
              <span className="readout text-3xl text-amber">{watchCount}</span> touching your watchlist.
            </p>
          </>
        ) : (
          <>
            <h2 id="card-zero" className="font-display text-3xl font-bold leading-tight">
              {brand.promise}
            </h2>
            <p className="measure text-steel">
              Every card is a world event and the stocks it moved, measured. Blips on the map are places where
              something is happening now.
            </p>
          </>
        )}
        <p className="flex items-center gap-2 text-sm text-signal">
          <span aria-hidden="true" className="readout animate-bounce text-xl motion-reduce:animate-none">
            ▲
          </span>
          Swipe up, or press J, to start
        </p>
      </div>
    </section>
  );
}

function PulseColumn({ title, rows }: { title: string; rows: FeedSnapshot["pulse"]["gainers"] }) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-steel">{title}</h3>
      <ol className="hairline border-y border-gridline">
        {rows.map((r, i) => (
          <li key={r.symbol}>
            <Link href={`/stocks/${r.symbol}`} className="grid min-h-12 grid-cols-[1.5rem_1fr_auto] items-center gap-2 py-1 hover:bg-glass-raised">
              <span className="readout text-lg text-steel">{i + 1}</span>
              <span className="min-w-0">
                <span className="readout block text-xl leading-none">{r.symbol}</span>
                <span className="block truncate text-xs text-steel">{formatPrice(r.price)}</span>
              </span>
              <Move value={r.changePct} className="text-sm" />
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function MarketPulseCard({ pulse }: { pulse: FeedSnapshot["pulse"] }) {
  return (
    <section aria-labelledby="pulse-title" className="flex h-full flex-col gap-4 px-4 py-4 sm:px-6">
      <div className="flex items-center justify-between">
        <h2 id="pulse-title" className="font-display text-2xl font-bold">Market pulse</h2>
        <DemoBadge />
      </div>
      <p className="text-steel">The biggest moves right now among stocks that pass the quality filter.</p>
      <div className="grid grid-cols-1 gap-5 min-[420px]:grid-cols-2">
        <PulseColumn title="Booming" rows={pulse.gainers} />
        <PulseColumn title="Declining" rows={pulse.losers} />
      </div>
      <div className="mt-auto flex gap-2">
        <ButtonLink href="/booming" variant="secondary" className="flex-1">See all gainers</ButtonLink>
        <ButtonLink href="/declining" variant="secondary" className="flex-1">See all losers</ButtonLink>
      </div>
    </section>
  );
}

export function PlaybookCard({ playbook }: { playbook: FeedSnapshot["playbooks"][number] }) {
  return (
    <section aria-labelledby={`pb-${playbook.slug}`} className="flex h-full flex-col gap-4 px-4 py-4 sm:px-6">
      <p className="text-sm text-signal">Playbook in 30 seconds</p>
      <h2 id={`pb-${playbook.slug}`} className="font-display text-3xl font-bold leading-tight">
        {playbook.title}
      </h2>
      <ol className="space-y-3">
        {playbook.bullets.map((b, i) => (
          <li key={i} className="grid grid-cols-[2rem_1fr] gap-2">
            <span className="readout text-2xl leading-none text-signal">{i + 1}</span>
            <span className="text-base leading-snug">{b}</span>
          </li>
        ))}
      </ol>
      <p className="rounded-panel border border-amber/40 bg-glass p-3 text-sm text-steel">
        <span className="font-semibold text-amber">Caveat: </span>
        {playbook.caveat}
      </p>
      <p className="mt-auto text-xs text-steel">Education, not investment advice. Full playbooks are reviewed by an editor before publishing.</p>
    </section>
  );
}

export function CaughtUpCard({ count }: { count: number }) {
  return (
    <section aria-labelledby="caught-up" className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
      <span aria-hidden="true" className="readout text-5xl text-signal [text-shadow:0_0_14px_rgb(0_229_255/0.5)]">
        All clear
      </span>
      <h2 id="caught-up" className="font-display text-2xl font-bold">You&apos;re all caught up</h2>
      <p className="measure text-steel">
        That&apos;s all {count} events from the last seven days. Keep scrolling for high-impact history related to your
        watchlist.
      </p>
    </section>
  );
}

export function OnThisDayCard({ event }: { event: MarketEvent }) {
  const top = event.tickers[0];
  return (
    <section aria-labelledby="otd" className="flex h-full flex-col justify-center gap-4 px-4 sm:px-6">
      <p className="text-sm text-amber">On this day in market history</p>
      <h2 id="otd" className="font-display text-2xl font-bold leading-tight">
        <Link href={`/events/${event.slug}`} className="hover:text-signal">
          {event.title.replace(/^Sample archive:\s*/, "")}
        </Link>
      </h2>
      <p className="measure text-steel">{event.summary}</p>
      {top ? (
        <p className="text-lg">
          <span className="readout text-2xl">{top.symbol}</span>{" "}
          <span className={top.movePct >= 0 ? "text-up" : "text-down"}>
            {top.movePct >= 0 ? "▲" : "▼"}
            {formatPct(top.movePct)}
          </span>{" "}
          <span className="text-sm text-steel">first session</span>
        </p>
      ) : null}
      <DemoBadge className="self-start" />
    </section>
  );
}

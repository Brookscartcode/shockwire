"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useAccount, useUserState } from "@/lib/client/account";
import { useCountUp } from "@/components/ui/live";
import { Move } from "@/components/ui/move";
import { DemoBadge } from "@/components/ui/badges";
import { Button, ButtonLink } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

interface WorldYear {
  events: number;
  tickersMoved: number;
  topCategory: { label: string; count: number };
  top: { slug: string; title: string; impact: number; symbol: string; movePct: number }[];
  biggest: { symbol: string; movePct: number; slug: string; title: string } | null;
}

/** A big number that counts up once when it scrolls into view (instant under reduced motion). */
function Stat({ value, label, suffix = "" }: { value: number; label: string; suffix?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setSeen(true), { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const v = useCountUp(value, seen, 700);
  return (
    <div ref={ref} className="rounded-panel border border-gridline bg-glass p-4">
      <p className="font-display text-4xl font-bold tabular-nums text-ice">
        {Math.round(v).toLocaleString("en-US")}
        {suffix}
      </p>
      <p className="mt-1 text-sm text-steel">{label}</p>
    </div>
  );
}

/** Year in review: the market's year from the event record, then the viewer's own year. */
export function WrappedClient({ year, world, predictionIds, eventIds }: { year: number; world: WorldYear; predictionIds: string[]; eventIds: string[] }) {
  const [guest, , { signedIn }] = useUserState();
  const { me } = useAccount();
  const toast = useToast();
  const votes = predictionIds.filter((id) => guest.votes[id]).length;
  const saved = eventIds.filter((id) => guest.savedEvents.includes(id)).length;
  const stats = me?.user?.stats;
  const nothingYet = !votes && !saved && !guest.watchlist.length && !stats;

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: `My ${year} on Shockwire`, url });
      else {
        await navigator.clipboard.writeText(url);
        toast("Link copied");
      }
    } catch {
      /* cancelled */
    }
  };

  return (
    <div className="space-y-8 pb-8">
      <header className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-signal">{year}, wrapped</p>
          <DemoBadge />
        </div>
        <h1 className="font-display text-3xl font-bold leading-tight">The year the world moved the market</h1>
        <p className="measure text-steel">Every event we tracked, the stocks they moved and what you did about it.</p>
      </header>

      <section aria-labelledby="w-world" className="space-y-3">
        <h2 id="w-world" className="font-display text-xl font-semibold">The market&apos;s year</h2>
        <div className="grid grid-cols-2 gap-3">
          <Stat value={world.events} label="world events measured" />
          <Stat value={world.tickersMoved} label="stocks and funds they moved" />
        </div>
        <p className="text-sm text-steel">
          The busiest beat was <span className="text-ice">{world.topCategory.label}</span>, with {world.topCategory.count} events.
        </p>
        {world.biggest ? (
          <Link href={`/events/${world.biggest.slug}`} className="block rounded-panel border border-gridline bg-glass p-4 hover:bg-glass-raised">
            <p className="text-xs text-steel">Biggest single reaction</p>
            <p className="mt-1 flex items-baseline gap-3">
              <span className="readout text-2xl">{world.biggest.symbol}</span>
              <Move value={world.biggest.movePct} className="font-display text-2xl font-bold" />
            </p>
            <p className="mt-1 text-sm text-steel">{world.biggest.title}</p>
          </Link>
        ) : null}
        <ol className="hairline rounded-panel border border-gridline bg-glass">
          {world.top.map((e, i) => (
            <li key={e.slug}>
              <Link href={`/events/${e.slug}`} className="flex items-center gap-3 px-4 py-3 hover:bg-glass-raised">
                <span className="readout w-6 shrink-0 text-xl text-signal">{i + 1}</span>
                <span className="min-w-0 flex-1 text-sm">{e.title}</span>
                {e.symbol ? (
                  <span className="inline-flex shrink-0 items-baseline gap-1 text-xs">
                    <span className="readout text-sm">{e.symbol}</span>
                    <Move value={e.movePct} />
                  </span>
                ) : null}
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="w-you" className="space-y-3">
        <h2 id="w-you" className="font-display text-xl font-semibold">Your year</h2>
        {nothingYet ? (
          <div className="rounded-panel border border-gridline bg-glass p-4 text-sm text-steel">
            Nothing here yet. Save events, vote on what happens next and build a watchlist, and your year fills in.
            <div className="mt-3">
              <ButtonLink href="/" size="sm">Go to the feed</ButtonLink>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Stat value={saved} label="events saved" />
            <Stat value={votes} label="calls made" />
            <Stat value={guest.watchlist.length} label="tickers watched" />
            {stats ? (
              <>
                <Stat value={stats.xp} label="XP earned" />
                <Stat value={stats.streak} label="day streak" />
                <Stat value={stats.predictionsMade ? Math.round((stats.predictionsCorrect / stats.predictionsMade) * 100) : 0} suffix="%" label="calls right" />
              </>
            ) : null}
          </div>
        )}
        {!signedIn && !nothingYet ? <p className="text-xs text-steel">Counted on this device. Sign in to keep your year across devices.</p> : null}
      </section>

      <Button variant="secondary" className="w-full" onClick={share}>
        Share your year
      </Button>
    </div>
  );
}

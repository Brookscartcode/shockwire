"use client";

import Link from "next/link";
import { useState } from "react";
import type { RadarData } from "@/lib/data";
import type { Hotspot, MarketEvent, Story } from "@/lib/types";
import { useUserState } from "@/lib/client/account";
import { formatPct } from "@/lib/utils/format";
import { RadarMap } from "@/components/map/radar-map";
import { Sheet } from "@/components/ui/sheet";
import { Chip } from "@/components/ui/chip";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badges";
import { useToast } from "@/components/ui/toast";
import { HotspotsReplay } from "./replay";

export function HotspotsClient({
  radar,
  hotspots,
  stories,
  events,
  now,
}: {
  radar: RadarData;
  hotspots: Hotspot[];
  stories: Story[];
  events: Pick<MarketEvent, "id" | "slug" | "title" | "status" | "baseStatus" | "hotspotId" | "storyId" | "tickers" | "occurredAt">[];
  now: number;
}) {
  const [active, setActive] = useState<Set<string> | null>(null);
  const shownRadar = active ? { ...radar, blips: radar.blips.filter((b) => active.has(b.id)) } : radar;
  const [selected, setSelected] = useState<string | null>(null);
  const [guest, setGuest, { requireAccount }] = useUserState();
  const toast = useToast();
  const spot = hotspots.find((h) => h.id === selected);
  const spotEvents = events.filter((e) => e.hotspotId === selected);
  const spotStories = stories.filter((s) => s.hotspotId === selected);

  const follow = (id: string) => {
    const on = guest.followedStories.includes(id);
    setGuest({ followedStories: on ? guest.followedStories.filter((x) => x !== id) : [...guest.followedStories, id] });
    if (on) toast("Stopped following story");
    else if (requireAccount("follow", "Following on this device. Create a free account to get story updates.", () => toast("Following story"))) {
      toast("Following story");
    }
  };

  return (
    <>
      <div className="dot-field border-y border-gridline px-2 py-3">
        <RadarMap data={shownRadar} interactive selected={selected} onSelect={setSelected} />
        <p className="px-2 text-xs text-steel">
          <span className="text-signal">Cyan</span> blips are active; <span className="text-amber">amber</span> blips are developing. Tap one for details.
        </p>
      </div>

      <HotspotsReplay events={events} now={now} onActive={setActive} />

      <ul className="mt-2 flex flex-wrap gap-2 px-3 sm:px-4" aria-label="Hotspots">
        {radar.blips.map((b) => (
          <li key={b.id}>
            <button type="button" onClick={() => setSelected(b.id)} className="min-h-11 rounded-full border border-gridline px-3 text-sm hover:bg-glass-raised">
              <span aria-hidden="true" className={b.developing ? "text-amber" : "text-signal"}>● </span>
              {b.name}
            </button>
          </li>
        ))}
      </ul>

      <section aria-labelledby="stories" className="mt-6 space-y-4 px-3 sm:px-4">
        <h2 id="stories" className="font-display text-xl font-semibold">Stories</h2>
        {stories.map((s) => {
          const timeline = events.filter((e) => e.storyId === s.id).sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
          const following = guest.followedStories.includes(s.id);
          return (
            <article key={s.id} id={s.slug} className="scroll-mt-28 rounded-panel border border-gridline bg-glass p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-semibold">
                    <Link href={`/stories/${s.slug}`} className="hover:text-signal">{s.title}</Link>
                  </h3>
                  <p className="text-sm text-steel">{s.summary}</p>
                </div>
                <Button size="sm" variant={following ? "secondary" : "primary"} onClick={() => follow(s.id)} className="shrink-0">
                  {following ? "Following" : "Follow story"}
                </Button>
              </div>
              <p className="mt-3 text-xs text-steel">Assets to watch</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {s.assetsToWatch.map((a) => (
                  <Link key={a} href={`/stocks/${a}`} className="readout rounded-full border border-gridline px-3 py-0.5 text-lg hover:border-signal">
                    {a}
                  </Link>
                ))}
              </div>
              {timeline.length ? (
                <ol className="mt-3 border-l border-gridline pl-4">
                  {timeline.map((e) => (
                    <li key={e.id} className="relative py-1.5">
                      <span aria-hidden="true" className="absolute -left-[21px] top-3 size-2.5 bg-signal" />
                      <Link href={`/events/${e.slug}`} className="text-sm hover:text-signal">{e.title.replace(/^Sample archive:\s*/, "")}</Link>
                    </li>
                  ))}
                </ol>
              ) : null}
            </article>
          );
        })}
      </section>

      <Sheet open={!!spot} onOpenChange={(o) => !o && setSelected(null)} title={spot?.name ?? ""} description="Active stories, exposed assets and recent measured reactions.">
        {spot ? (
          <div className="space-y-4 pb-4">
            <div>
              <p className="mb-1 text-xs text-steel">Exposed assets</p>
              <div className="flex flex-wrap gap-1.5">
                {spot.exposure.map((x) => <Chip key={x}>{x}</Chip>)}
              </div>
            </div>
            {spotStories.length ? (
              <div>
                <p className="mb-1 text-xs text-steel">Active stories</p>
                <ul className="space-y-1">
                  {spotStories.map((s) => (
                    <li key={s.id}>
                      <a href={`#${s.slug}`} onClick={() => setSelected(null)} className="text-sm text-signal hover:underline">{s.title}</a>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div>
              <p className="mb-1 text-xs text-steel">Last 30 days</p>
              <ul className="hairline border-y border-gridline">
                {spotEvents.map((e) => {
                  const top = e.tickers[0];
                  return (
                    <li key={e.id} className="py-2">
                      <div className="mb-1"><StatusBadge status={e.status} confirmed={e.baseStatus === "confirmed"} /></div>
                      <Link href={`/events/${e.slug}`} className="text-sm hover:text-signal">{e.title}</Link>
                      {top ? (
                        <p className="text-xs text-steel">
                          {top.symbol} <span className={top.movePct >= 0 ? "text-up" : "text-down"}>{top.movePct >= 0 ? "▲" : "▼"}{formatPct(top.movePct, 1)}</span>
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        ) : null}
      </Sheet>
    </>
  );
}

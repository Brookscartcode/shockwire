"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import type { BriefingPayload } from "@/lib/briefing/build";
import { DemoBadge } from "@/components/ui/badges";
import { Move } from "@/components/ui/move";
import { Panel, SectionTitle } from "@/components/ui/panel";
import { useToast } from "@/components/ui/toast";

/** The Daily Briefing card stack: three events, three movers, one lesson (BUILD_PROMPT 8). */
export function BriefingClient() {
  const toast = useToast();
  const counted = useRef(false);
  const { data, isLoading } = useQuery({
    queryKey: ["briefing"],
    queryFn: async () => (await fetch("/api/briefing").then((r) => r.json())) as { briefing: BriefingPayload | null },
  });
  const b = data?.briefing;

  useEffect(() => {
    if (!b || counted.current) return;
    counted.current = true;
    fetch("/api/briefing", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "read", day: b.day }) })
      .then((r) => r.json())
      .then((r) => r.xp && toast(`+${r.xp} XP for reading the briefing`))
      .catch(() => {});
  }, [b, toast]);

  if (isLoading) return <Panel className="p-4 text-sm text-steel">Loading the briefing…</Panel>;
  if (!b) return <Panel className="p-4 text-sm text-steel">Today&apos;s briefing isn&apos;t ready yet. It&apos;s built each morning before the open.</Panel>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <time className="text-sm text-steel" dateTime={b.day}>
          {new Date(`${b.day}T12:00:00Z`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
        </time>
        {b.isSample ? <DemoBadge /> : null}
      </div>
      <p className="measure text-lg">{b.intro}</p>

      <section aria-labelledby="brief-events" className="space-y-2">
        <SectionTitle id="brief-events">Three events</SectionTitle>
        <ol className="space-y-2">
          {b.events.map((e) => (
            <li key={e.id}>
              <Panel className="p-3">
                <Link href={`/events/${e.slug}`} className="block font-semibold text-ice hover:underline">
                  {e.title}
                </Link>
                <p className="text-xs text-steel">
                  {e.measured ? `Measured impact ${e.measured}` : `Predicted impact ${e.severity}`} · {e.category.replace("_", " ")}
                </p>
              </Panel>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="brief-movers" className="space-y-2">
        <SectionTitle id="brief-movers">Three movers</SectionTitle>
        <ul className="grid gap-2 sm:grid-cols-3">
          {b.movers.map((m) => (
            <li key={m.symbol}>
              <Panel className="p-3">
                <Link href={`/stocks/${m.symbol}`} className="font-semibold text-ice hover:underline">
                  {m.symbol}
                </Link>
                <p className="truncate text-xs text-steel">{m.name}</p>
                <Move value={m.changePct} />
                {m.delayed ? <p className="text-xs text-steel">Delayed</p> : null}
              </Panel>
            </li>
          ))}
        </ul>
      </section>

      {b.lesson ? (
        <section aria-labelledby="brief-lesson" className="space-y-2">
          <SectionTitle id="brief-lesson">One lesson: {b.lesson.title}</SectionTitle>
          <Panel className="space-y-2 p-3">
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {b.lesson.bullets.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
            <p className="text-xs text-steel">{b.lesson.caveat}</p>
          </Panel>
        </section>
      ) : null}
      <p className="text-xs text-steel">Information and education only, not investment advice.</p>
    </div>
  );
}

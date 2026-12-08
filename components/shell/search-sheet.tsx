"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useDeferredValue, useId, useState } from "react";
import { Sheet } from "@/components/ui/sheet";
import { PixelAvatar } from "@/components/ui/pixel-avatar";
import { Monogram } from "@/components/ui/badges";

interface Results {
  tickers: { symbol: string; name: string }[];
  events: { slug: string; title: string }[];
  stories: { slug: string; title: string }[];
  people: { handle: string; displayName: string; avatar: number }[];
}

export function SearchSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [q, setQ] = useState("");
  const deferred = useDeferredValue(q.trim());
  const inputId = useId();
  const { data, isFetching, isError } = useQuery({
    queryKey: ["search", deferred],
    enabled: deferred.length > 0,
    staleTime: 30_000,
    queryFn: async (): Promise<Results> => {
      const res = await fetch(`/api/search?q=${encodeURIComponent(deferred)}`);
      if (!res.ok) throw new Error("Search failed");
      return res.json();
    },
  });
  const close = () => onOpenChange(false);
  const empty = data && !data.tickers.length && !data.events.length && !data.stories.length && !data.people.length;

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Search" description="Tickers, events, stories and people.">
      <label htmlFor={inputId} className="sr-only">
        Search
      </label>
      <input
        id={inputId}
        autoFocus
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Try NVDA, oil, Red Sea or tapequeen"
        className="min-h-12 w-full rounded-panel border border-steel bg-glass px-4 text-base text-ice placeholder:text-steel focus:border-signal"
      />
      <div className="mt-4 min-h-40 pb-4" aria-live="polite">
        {isError ? <p className="text-sm text-amber">Search didn&apos;t load. Check your connection and try again.</p> : null}
        {!deferred ? <p className="text-sm text-steel">Start typing to search.</p> : null}
        {deferred && isFetching && !data ? <p className="text-sm text-steel">Searching…</p> : null}
        {empty ? <p className="text-sm text-steel">No matches for &ldquo;{deferred}&rdquo;. Try a ticker symbol or a place.</p> : null}
        {data?.tickers.length ? (
          <Group title="Tickers">
            {data.tickers.map((t) => (
              <Link key={t.symbol} href={`/stocks/${t.symbol}`} onClick={close} className="flex min-h-12 items-center gap-3 px-2 hover:bg-glass">
                <Monogram symbol={t.symbol} size={28} />
                <span className="readout text-lg">{t.symbol}</span>
                <span className="truncate text-sm text-steel">{t.name}</span>
              </Link>
            ))}
          </Group>
        ) : null}
        {data?.events.length ? (
          <Group title="Events">
            {data.events.map((e) => (
              <Link key={e.slug} href={`/events/${e.slug}`} onClick={close} className="flex min-h-12 items-center px-2 text-sm hover:bg-glass">
                {e.title}
              </Link>
            ))}
          </Group>
        ) : null}
        {data?.stories.length ? (
          <Group title="Stories">
            {data.stories.map((s) => (
              <Link key={s.slug} href={`/hotspots#${s.slug}`} onClick={close} className="flex min-h-12 items-center px-2 text-sm hover:bg-glass">
                {s.title}
              </Link>
            ))}
          </Group>
        ) : null}
        {data?.people.length ? (
          <Group title="People">
            {data.people.map((p) => (
              <Link key={p.handle} href={`/social?user=${p.handle}`} onClick={close} className="flex min-h-12 items-center gap-3 px-2 hover:bg-glass">
                <PixelAvatar seed={p.avatar} size={28} />
                <span className="text-sm text-magenta">@{p.handle}</span>
                <span className="text-sm text-steel">{p.displayName}</span>
              </Link>
            ))}
          </Group>
        ) : null}
      </div>
    </Sheet>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-4">
      <h3 className="mb-1 text-xs font-semibold text-steel">{title}</h3>
      <div className="hairline">{children}</div>
    </section>
  );
}

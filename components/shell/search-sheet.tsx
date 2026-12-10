"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useDeferredValue, useId, useState } from "react";
import { Sheet } from "@/components/ui/sheet";
import { PixelAvatar } from "@/components/ui/pixel-avatar";
import { Monogram } from "@/components/ui/badges";

/** Places you can jump to from the palette. Matched by label and keywords. */
const pages = [
  { href: "/", label: "News feed", keys: "feed events home" },
  { href: "/booming", label: "Booming", keys: "gainers up movers" },
  { href: "/declining", label: "Declining", keys: "losers down movers" },
  { href: "/calendar", label: "Calendar", keys: "earnings fed cpi schedule expected move" },
  { href: "/hotspots", label: "Hotspots", keys: "map world replay" },
  { href: "/database", label: "Event database", keys: "archive history" },
  { href: "/social", label: "The Floor", keys: "social trades posts scorecard" },
  { href: "/profile", label: "Your profile", keys: "me xp level" },
  { href: "/wrapped", label: "Your year, wrapped", keys: "recap review year" },
  { href: "/settings", label: "Settings", keys: "motion colorblind display" },
  { href: "/pricing", label: "Plans and pricing", keys: "upgrade pro" },
];

/** Arrow keys move through the palette's links; Enter follows the focused one. */
function arrowNav(e: React.KeyboardEvent<HTMLElement>) {
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  const links = [...e.currentTarget.querySelectorAll<HTMLAnchorElement>("[data-pal]")];
  if (!links.length) return;
  e.preventDefault();
  const i = links.indexOf(document.activeElement as HTMLAnchorElement);
  const next = e.key === "ArrowDown" ? (i + 1) % links.length : i <= 0 ? links.length - 1 : i - 1;
  links[next].focus();
}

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
  const needle = deferred.toLowerCase();
  const pageHits = needle ? pages.filter((p) => `${p.label} ${p.keys}`.toLowerCase().includes(needle)) : pages;
  const empty = data && !pageHits.length && !data.tickers.length && !data.events.length && !data.stories.length && !data.people.length;

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Search" description="Tickers, events, stories, people and pages. Arrow keys move, Enter opens.">
      <div onKeyDown={arrowNav}>
      <label htmlFor={inputId} className="sr-only">
        Search
      </label>
      <input
        id={inputId}
        autoFocus
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Try NVDA, oil, Red Sea or calendar"
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            (e.currentTarget.closest("div")?.querySelector("[data-pal]") as HTMLElement | null)?.focus();
            e.stopPropagation();
          }
        }}
        className="min-h-12 w-full rounded-panel border border-steel bg-glass px-4 text-base text-ice placeholder:text-steel focus:border-signal"
      />
      <div className="mt-4 min-h-40 pb-4" aria-live="polite">
        {isError ? <p className="text-sm text-amber">Search didn&apos;t load. Check your connection and try again.</p> : null}
        {!deferred ? <p className="mb-3 text-sm text-steel">Start typing to search, or jump to a page.</p> : null}
        {deferred && isFetching && !data ? <p className="text-sm text-steel">Searching…</p> : null}
        {empty ? <p className="text-sm text-steel">No matches for &ldquo;{deferred}&rdquo;. Try a ticker symbol or a place.</p> : null}
        {pageHits.length ? (
          <Group title="Jump to">
            {pageHits.slice(0, deferred ? 4 : pages.length).map((p) => (
              <Link key={p.href} data-pal href={p.href} onClick={close} className="flex min-h-11 items-center px-2 text-sm hover:bg-glass focus:bg-glass">
                {p.label}
              </Link>
            ))}
          </Group>
        ) : null}
        {data?.tickers.length ? (
          <Group title="Tickers">
            {data.tickers.map((t) => (
              <Link key={t.symbol} data-pal href={`/stocks/${t.symbol}`} onClick={close} className="flex min-h-12 items-center gap-3 px-2 hover:bg-glass">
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
              <Link key={e.slug} data-pal href={`/events/${e.slug}`} onClick={close} className="flex min-h-12 items-center px-2 text-sm hover:bg-glass">
                {e.title}
              </Link>
            ))}
          </Group>
        ) : null}
        {data?.stories.length ? (
          <Group title="Stories">
            {data.stories.map((s) => (
              <Link key={s.slug} data-pal href={`/stories/${s.slug}`} onClick={close} className="flex min-h-12 items-center px-2 text-sm hover:bg-glass">
                {s.title}
              </Link>
            ))}
          </Group>
        ) : null}
        {data?.people.length ? (
          <Group title="People">
            {data.people.map((p) => (
              <Link key={p.handle} data-pal href={`/u/${p.handle}`} onClick={close} className="flex min-h-12 items-center gap-3 px-2 hover:bg-glass">
                <PixelAvatar seed={p.avatar} size={28} />
                <span className="text-sm text-magenta">@{p.handle}</span>
                <span className="text-sm text-steel">{p.displayName}</span>
              </Link>
            ))}
          </Group>
        ) : null}
      </div>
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

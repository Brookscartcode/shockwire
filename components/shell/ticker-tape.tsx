"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLiveQuotes } from "@/lib/client/quotes";
import { useReducedMotion } from "@/lib/client/store";
import { direction, formatPct, formatPrice } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";
import { PriceFlash } from "@/components/ui/live";

export interface TapeItem {
  symbol: string;
  label: string;
  price: number;
  changePct: number;
}

function Item({ item }: { item: TapeItem }) {
  const dir = direction(item.changePct);
  return (
    <Link
      href={`/stocks/${encodeURIComponent(item.symbol)}`}
      className="readout flex shrink-0 items-baseline gap-2 px-4 text-lg leading-none text-ice hover:text-signal"
      tabIndex={-1}
    >
      <span className="text-steel">{item.label}</span>
      <PriceFlash value={item.price}>{formatPrice(item.price)}</PriceFlash>
      <span className={dir === "up" ? "text-up" : dir === "down" ? "text-down" : "text-steel"}>
        {dir === "up" ? "▲" : dir === "down" ? "▼" : "■"}
        {formatPct(item.changePct)}
      </span>
    </Link>
  );
}

/**
 * Scrolling ticker tape under the top bar. Pauses on hover, focus or touch. Under reduced motion it
 * becomes a static line that rotates one item every 4 seconds.
 */
export function TickerTape({ initial }: { initial: TapeItem[] }) {
  const reduced = useReducedMotion();
  const { data } = useLiveQuotes(initial.map((i) => i.symbol));
  const [paused, setPaused] = useState(false);
  const [index, setIndex] = useState(0);
  const items = initial.map((i) => {
    const q = data?.get(i.symbol);
    return q ? { ...i, price: q.price, changePct: q.changePct } : i;
  });

  useEffect(() => {
    if (!reduced) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % initial.length), 4000);
    return () => window.clearInterval(id);
  }, [reduced, initial.length]);

  const summary = items.map((i) => `${i.label} ${formatPct(i.changePct)}`).join(", ");

  return (
    <div
      className="tape fixed inset-x-0 top-[var(--topbar-h)] z-40 flex h-[var(--tape-h)] items-center overflow-hidden border-b border-gridline bg-void"
      data-paused={paused}
      onTouchStart={() => setPaused(true)}
      onTouchEnd={() => setPaused(false)}
      role="region"
      aria-label="Market ticker tape"
    >
      <p className="sr-only">{summary}</p>
      {reduced ? (
        <div aria-hidden="true" className="flex w-full items-center justify-center gap-2">
          <Item item={items[index % items.length]} />
          <Item item={items[(index + 1) % items.length]} />
        </div>
      ) : (
        <div aria-hidden="true" className={cn("tape-track flex w-max")}>
          {[...items, ...items].map((it, i) => (
            <Item key={`${it.symbol}-${i}`} item={it} />
          ))}
        </div>
      )}
    </div>
  );
}

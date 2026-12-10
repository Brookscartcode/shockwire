"use client";

import Link from "next/link";
import { useUserState } from "@/lib/client/account";
import { useLiveQuotes } from "@/lib/client/quotes";
import { formatPrice } from "@/lib/utils/format";
import { Move } from "@/components/ui/move";
import { PriceFlash } from "@/components/ui/live";
import { Skeleton } from "@/components/ui/skeleton";
import { RollingNumber } from "@/components/ui/rolling-number";

/** Watchlist with mini quotes. Guest watchlist lives in localStorage until sign-in (Phase 2). */
export function WatchlistRail({ initial }: { initial: { symbol: string; name: string; price: number; changePct: number }[] }) {
  const [guest] = useUserState();
  const symbols = guest.watchlist;
  const { data, isError } = useLiveQuotes(symbols);
  const names = new Map(initial.map((i) => [i.symbol, i.name]));

  return (
    <section aria-labelledby="watchlist-title">
      <div className="flex items-baseline justify-between px-4 pb-2 pt-4">
        <h2 id="watchlist-title" className="font-display text-lg font-semibold">Watchlist</h2>
        <Link href="/profile#watchlist" className="text-sm text-signal hover:underline">Edit</Link>
      </div>
      {isError ? <p className="px-4 text-sm text-amber">Prices didn&apos;t load. Retrying in 15 seconds.</p> : null}
      {symbols.length === 0 ? (
        <p className="px-4 text-sm text-steel">No tickers yet. Add a few to see events that touch them.</p>
      ) : (
        <ul className="hairline border-y border-gridline">
          {symbols.map((s) => {
            const q = data?.get(s) ?? initial.find((i) => i.symbol === s);
            return (
              <li key={s}>
                <Link href={`/stocks/${s}`} className="grid min-h-12 grid-cols-[1fr_auto] items-center gap-x-3 px-4 py-1.5 hover:bg-glass-raised">
                  <span className="min-w-0">
                    <span className="readout block text-lg leading-tight">{s}</span>
                    <span className="block truncate text-xs text-steel">{names.get(s) ?? ""}</span>
                  </span>
                  {q ? (
                    <span className="text-right text-sm">
                      <PriceFlash value={q.price}><RollingNumber value={formatPrice(q.price)} className="block" /></PriceFlash>
                      <Move value={q.changePct} className="text-xs" />
                    </span>
                  ) : (
                    <Skeleton className="h-8 w-16" />
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

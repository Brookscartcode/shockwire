import Link from "next/link";
import { getFeedSnapshot, getMovers } from "@/lib/data";
import { formatPrice } from "@/lib/utils/format";
import { Move } from "@/components/ui/move";
import { StatusBadge, DemoBadge } from "@/components/ui/badges";
import { TimeAgo } from "@/components/ui/live";

/** Desktop right rail: live movers and developing stories. */
export async function RightRail() {
  const [up, down, feed] = await Promise.all([
    getMovers({ direction: "up", timeframe: "1D", view: "gainers", quality: true, limit: 5 }),
    getMovers({ direction: "down", timeframe: "1D", view: "losers", quality: true, limit: 5 }),
    getFeedSnapshot(),
  ]);
  const developing = feed.live.filter((e) => e.status !== "confirmed").slice(0, 4);
  const rows = [...up, ...down];
  return (
    <div className="space-y-6 pb-8">
      <section aria-labelledby="rail-movers">
        <div className="flex items-baseline justify-between px-4 pb-2 pt-4">
          <h2 id="rail-movers" className="font-display text-lg font-semibold">Live movers</h2>
          <DemoBadge />
        </div>
        <ul className="hairline border-y border-gridline">
          {rows.map((m) => (
            <li key={m.ticker.symbol}>
              <Link href={`/stocks/${m.ticker.symbol}`} className="grid min-h-11 grid-cols-[1fr_auto_auto] items-center gap-3 px-4 hover:bg-glass-raised">
                <span className="readout text-lg">{m.ticker.symbol}</span>
                <span className="text-sm tabular-nums text-steel">{formatPrice(m.quote.price)}</span>
                <Move value={m.quote.changePct} className="w-20 justify-end text-sm" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="rail-dev">
        <h2 id="rail-dev" className="px-4 pb-2 font-display text-lg font-semibold">Developing stories</h2>
        {developing.length === 0 ? (
          <p className="px-4 text-sm text-steel">Nothing developing right now. Confirmed events are in the feed.</p>
        ) : (
          <ul className="hairline border-y border-gridline">
            {developing.map((e) => (
              <li key={e.id}>
                <Link href={`/events/${e.slug}`} className="block px-4 py-3 hover:bg-glass-raised">
                  <span className="flex items-center gap-2">
                    <StatusBadge status={e.status} confirmed={e.baseStatus === "confirmed"} />
                    <TimeAgo iso={e.occurredAt} initialNow={feed.now} className="text-xs text-steel" />
                  </span>
                  <span className="mt-1.5 block text-sm leading-snug">{e.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

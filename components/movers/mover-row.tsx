import Link from "next/link";
import { sectorEtfs } from "@/config/impact";
import type { Mover, RiskFlag } from "@/lib/types";
import { cn } from "@/lib/utils/cn";
import { formatMarketCap, formatPct } from "@/lib/utils/format";
import { Chip } from "@/components/ui/chip";
import { Monogram } from "@/components/ui/badges";
import { Sparkline } from "@/components/ui/sparkline";
import { LiveMove, LivePrice } from "@/components/ui/live-quotes";
import { MomentumScore, LockedInsight } from "./mover-bits";

const riskLabel: Record<RiskFlag, string> = {
  earnings_miss: "Earnings miss",
  guidance_cut: "Guidance cut",
  downgrade: "Downgrade",
  offering: "Share offering",
  legal: "Legal or regulatory",
  halt: "Trading halt",
};

/** Dense terminal row. Rank is a real sequence; numbers are right-aligned. */
export function MoverRow({ m, direction, timeframe }: { m: Mover; direction: "up" | "down"; timeframe: string }) {
  const q = m.quote;
  const nearHigh = q.price >= q.high52 * 0.97;
  const nearLow = q.price <= q.low52 * 1.03;
  const isDay = timeframe === "1D";
  return (
    <li className="relative px-3 py-3 hover:bg-glass sm:px-4">
      <div className="grid grid-cols-[2rem_auto_minmax(0,1fr)_auto] items-start gap-x-3">
        <span className="readout pt-1 text-2xl leading-none text-steel" aria-label={`Rank ${m.rank}`}>
          {String(m.rank).padStart(2, "0")}
        </span>
        <Monogram symbol={m.ticker.symbol} size={36} />
        <div className="min-w-0">
          <Link href={`/stocks/${m.ticker.symbol}`} className="after:absolute after:inset-0 after:content-['']">
            <span className="readout block text-2xl leading-none text-ice">{m.ticker.symbol}</span>
            <span className="block truncate text-sm text-steel">{m.ticker.name}</span>
          </Link>
        </div>
        <div className="text-right">
          {isDay ? (
            <LiveMove symbol={m.ticker.symbol} changePct={m.movePct} className="font-display text-xl font-semibold" />
          ) : (
            <span className={cn("font-display text-xl font-semibold", m.movePct >= 0 ? "text-up" : "text-down")}>
              {m.movePct >= 0 ? "▲" : "▼"} {formatPct(m.movePct)}
            </span>
          )}
          <span className="block text-sm tabular-nums text-steel">
            $<LivePrice symbol={m.ticker.symbol} price={q.price} />
          </span>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-[calc(2rem+0.75rem)] sm:pl-[calc(2rem+36px+1.5rem)]">
        <Sparkline points={m.sparkline} width={84} height={24} baseline={isDay ? q.prevClose : undefined} label={`${m.ticker.symbol} ${timeframe} trend ${formatPct(m.movePct)}`} />
        {q.relVolume >= 1.5 ? <Chip tone="signal">{q.relVolume.toFixed(1)}× usual volume</Chip> : null}
        <Chip>{formatMarketCap(m.ticker.marketCap)}</Chip>
        <Chip>{m.ticker.sector}</Chip>
        {direction === "up" && nearHigh ? <Chip tone="signal">Near 52-week high</Chip> : null}
        {direction === "down" && nearLow ? <Chip tone="amber">Near 52-week low</Chip> : null}
        {m.catalyst?.eventSlug ? <Chip tone="amber">Linked event</Chip> : null}
      </div>

      <div className="mt-2 space-y-2 pl-[calc(2rem+0.75rem)] sm:pl-[calc(2rem+36px+1.5rem)]">
        <p className="line-clamp-1 text-sm">
          {m.catalyst ? (
            <>
              <span className="text-steel">Catalyst: </span>
              {m.catalyst.eventSlug ? (
                <Link href={`/events/${m.catalyst.eventSlug}`} className="relative z-10 hover:text-signal">
                  {m.catalyst.text}
                </Link>
              ) : (
                m.catalyst.text
              )}{" "}
              <span className="text-xs text-steel">({m.catalyst.sourceCount} sources)</span>
            </>
          ) : (
            <span className="text-steel">No clear catalyst in the news we track.</span>
          )}
        </p>

        {direction === "down" ? (
          <>
            <Attribution a={m.attribution} total={q.changePct} />
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-steel">{formatPct(m.drawdownPct, 1)} from 52-week high</span>
              {m.riskFlags.map((f) => (
                <Chip key={f} tone="amber">{riskLabel[f]}</Chip>
              ))}
            </div>
          </>
        ) : null}

        <div className="relative z-10 flex flex-wrap items-center gap-x-4 gap-y-1">
          <Sentiment bull={m.bullShare} />
          <MomentumScore score={m.momentum} />
          {direction === "down" ? <LockedInsight /> : null}
        </div>
      </div>
    </li>
  );
}

function Sentiment({ bull }: { bull: number }) {
  return (
    <span className="flex items-center gap-2 text-xs text-steel">
      <span className="text-magenta">Community</span>
      <span className="flex h-1.5 w-20 overflow-hidden rounded-full bg-glass-raised" role="img" aria-label={`${bull}% bullish, ${100 - bull}% bearish`}>
        <span className="bg-magenta" style={{ width: `${bull}%` }} />
      </span>
      <span className="tabular-nums">{bull}% bullish</span>
    </span>
  );
}

/** Splits today's move into market, sector and company-specific parts. */
function Attribution({ a, total }: { a: Mover["attribution"]; total: number }) {
  const parts = [
    { key: "Market", v: a.market, cls: "bg-steel" },
    { key: `Sector (${a.sectorEtf})`, v: a.sector, cls: "bg-amber" },
    { key: "Stock", v: a.stock, cls: "bg-signal" },
  ];
  const sum = parts.reduce((s, p) => s + Math.abs(p.v), 0) || 1;
  const etfKnown = Object.values(sectorEtfs).includes(a.sectorEtf);
  return (
    <div>
      <p className="mb-1 text-xs text-steel">Market, sector or stock?</p>
      <div className="flex h-2 overflow-hidden rounded-[1px]" role="img" aria-label={`Of today's ${formatPct(total)}: market ${formatPct(a.market)}, sector ${formatPct(a.sector)}, stock-specific ${formatPct(a.stock)}.`}>
        {parts.map((p) => (
          <span key={p.key} className={p.cls} style={{ width: `${(Math.abs(p.v) / sum) * 100}%` }} />
        ))}
      </div>
      <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-steel">
        {parts.map((p) =>
          p.key.startsWith("Sector") && !etfKnown ? null : (
            <span key={p.key} className="inline-flex items-center gap-1">
              <span aria-hidden="true" className={cn("size-2 rounded-[1px]", p.cls)} />
              {p.key} {formatPct(p.v, 1)}
            </span>
          ),
        )}
      </p>
    </div>
  );
}

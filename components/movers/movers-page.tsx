import { Suspense } from "react";
import { boomingViews, decliningViews, freeRows, timeframes, type Timeframe } from "@/config/movers";
import { getMovers, getSectors } from "@/lib/data";
import type { MoverView } from "@/lib/providers/types";
import { DemoBadge } from "@/components/ui/badges";
import { Skeleton } from "@/components/ui/skeleton";
import { LiveQuotesProvider } from "@/components/ui/live-quotes";
import { MoversControls, type MoversParams } from "./controls";
import { MoverRow } from "./mover-row";
import { UpsellRow } from "./upsell-row";
import { ads } from "@/config/ads";
import { getSession } from "@/lib/auth/session";
import { planFor } from "@/lib/billing";
import { can, limit } from "@/lib/billing/entitlements";
import { hasDatabase } from "@/lib/db";
import { SponsoredSlot } from "@/components/ads/sponsored";

type SP = Promise<Record<string, string | string[] | undefined>>;

function parse(sp: Record<string, string | string[] | undefined>, direction: "up" | "down"): MoversParams {
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const views = direction === "up" ? boomingViews : decliningViews;
  const tf = one("tf");
  const view = one("view");
  return {
    tf: (timeframes as readonly string[]).includes(tf ?? "") ? (tf as Timeframe) : "1D",
    view: views.some((v) => v.id === view) ? view! : views[0].id,
    sector: one("sector") ?? "all",
    cap: one("cap") ?? "all",
    price: ["10", "50", "100"].includes(one("price") ?? "") ? one("price")! : "all",
    exchange: ["NASDAQ", "NYSE"].includes(one("exchange") ?? "") ? one("exchange")! : "all",
    smallcaps: one("smallcaps") === "1",
  };
}

async function MoversList({ direction, searchParams }: { direction: "up" | "down"; searchParams: SP }) {
  const params = parse(await searchParams, direction);
  const plan = await planFor(hasDatabase() ? await getSession() : null);
  const maxRows = Math.min(limit(plan, "moversRows"), 100);
  const [rows, sectors] = await Promise.all([
    getMovers({
      direction,
      timeframe: params.tf,
      view: params.view as MoverView,
      sector: params.sector,
      capBand: params.cap,
      minPrice: params.price === "all" ? undefined : Number(params.price),
      exchange: params.exchange,
      quality: !params.smallcaps,
      limit: maxRows,
    }),
    getSectors(),
  ]);
  const views = direction === "up" ? boomingViews : decliningViews;
  return (
    <>
      <div className="px-3 pb-3 sm:px-4">
        <MoversControls params={params} views={views} sectors={sectors} />
      </div>
      {rows.length === 0 ? (
        <p className="border-t border-gridline px-4 py-10 text-center text-steel">
          Nothing matches these filters right now. Try another view or clear a filter.
        </p>
      ) : (
        <LiveQuotesProvider symbols={rows.map((r) => r.ticker.symbol)}>
          <ol className="hairline border-y border-gridline" aria-label={`${views.find((v) => v.id === params.view)?.label}, ${params.tf}`}>
            {rows.map((m, i) => (
              <MoverRowWithAd key={m.ticker.symbol} index={i} showAd={!can(plan, "adFree")} tab={direction === "up" ? "booming" : "declining"}>
                <MoverRow m={m} direction={direction} timeframe={params.tf} />
              </MoverRowWithAd>
            ))}
          </ol>
          {plan === "free" && rows.length >= freeRows ? <UpsellRow /> : null}
        </LiveQuotesProvider>
      )}
      <p className="px-4 py-4 text-xs text-steel">
        Prices delayed 15 minutes. Quality filter on by default: price $3 and up, market cap $300M and up, average volume
        500,000 and up. Information only, not investment advice.
      </p>
    </>
  );
}

/** One sponsored row in the list, placed below rank N (config/ads.ts), free plan only. */
function MoverRowWithAd({ index, showAd, tab, children }: { index: number; showAd: boolean; tab: string; children: React.ReactNode }) {
  return (
    <>
      {children}
      {showAd && index === ads.moversAfterRank - 1 ? <SponsoredSlot placement="movers" tab={tab} as="li" /> : null}
    </>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-px px-3 sm:px-4">
      <Skeleton className="mb-3 h-11 w-64" />
      {Array.from({ length: 6 }, (_, i) => (
        <Skeleton key={i} className="h-28" />
      ))}
    </div>
  );
}

export function MoversPage({ direction, searchParams }: { direction: "up" | "down"; searchParams: SP }) {
  const title = direction === "up" ? "Booming" : "Declining";
  const sub =
    direction === "up"
      ? "Today's biggest gainers, with the news behind them."
      : "Today's biggest losers, and whether the market, the sector or the company did it.";
  return (
    <div className="mx-auto max-w-3xl">
      <header className="flex items-start justify-between gap-3 px-3 pb-3 pt-4 sm:px-4">
        <div>
          <h1 className="font-display text-2xl font-bold">{title}</h1>
          <p className="mt-0.5 text-sm text-steel">{sub}</p>
        </div>
        <DemoBadge className="mt-1 shrink-0" />
      </header>
      <Suspense fallback={<ListSkeleton />}>
        <MoversList direction={direction} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

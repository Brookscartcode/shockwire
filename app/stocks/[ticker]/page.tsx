import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getStock } from "@/lib/data";
import { marketData } from "@/lib/providers";
import { cn } from "@/lib/utils/cn";
import { formatCompact, formatMarketCap, formatPct, formatPrice, shortDate } from "@/lib/utils/format";
import { hashString } from "@/lib/utils/random";
import { DemoBadge, Monogram } from "@/components/ui/badges";
import { Chip } from "@/components/ui/chip";
import { Panel, SectionTitle } from "@/components/ui/panel";
import { StatGrid } from "@/components/ui/stat-grid";
import { TimeAgo } from "@/components/ui/live";
import { LiveChange, LiveMove, LivePrice, LiveQuotesProvider } from "@/components/ui/live-quotes";
import { PriceChart } from "@/components/stock/price-chart";
import { BullBearVote, StockActions } from "@/components/stock/stock-actions";
import { PartnerLinks } from "@/components/affiliates/partner-links";
import { PostCard } from "@/components/social/trade-ticket";
import { WhyExplainer } from "@/components/stock/why-explainer";

export async function generateStaticParams() {
  const tickers = await marketData().listTickers();
  return tickers.map((t) => ({ ticker: t.symbol }));
}

export async function generateMetadata({ params }: PageProps<"/stocks/[ticker]">): Promise<Metadata> {
  const { ticker } = await params;
  const data = await getStock(decodeURIComponent(ticker));
  if (!data) return { title: "Ticker not found" };
  const dir = data.quote.changePct >= 0 ? "up" : "down";
  return {
    title: `Why is ${data.ticker.symbol} ${dir} today? ${data.ticker.name} stock`,
    description: `${data.ticker.name} (${data.ticker.symbol}) price, the news moving it, and every world event that moved it before.`,
  };
}

export default function StockPage({ params }: PageProps<"/stocks/[ticker]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <StockBody params={params} />
    </Suspense>
  );
}

function PageSkeleton() {
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-3 pt-4 sm:px-4" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-6 w-40" />
      <Skeleton className="h-12 w-3/4" />
      <Skeleton className="h-64 w-full" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}

async function StockBody({ params }: { params: PageProps<"/stocks/[ticker]">["params"] }) {
  const { ticker } = await params;
  const data = await getStock(decodeURIComponent(ticker));
  if (!data) notFound();
  const { ticker: t, quote: q, events, peers, history, why, posts, users, earnings, now } = data;
  const rangePct = ((q.price - q.low52) / (q.high52 - q.low52 || 1)) * 100;
  const bull = 30 + (hashString(t.symbol) % 50);
  const userById = new Map(users.map((u) => [u.id, u]));

  return (
    <LiveQuotesProvider symbols={[t.symbol, ...peers.map((p) => p.symbol)]}>
      <div className="mx-auto max-w-3xl space-y-6 px-3 pt-4 sm:px-4">
        <header className="space-y-2">
          <div className="flex items-center gap-3">
            <Monogram symbol={t.symbol} size={44} />
            <div className="min-w-0 flex-1">
              <h1 className="flex items-baseline gap-2">
                <span className="readout text-4xl leading-none">{t.symbol}</span>
                <span className="truncate text-base text-steel">{t.name}</span>
              </h1>
              <p className="text-xs text-steel">{t.exchange}, {t.sector}</p>
            </div>
            <DemoBadge />
          </div>
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <span className="font-display text-4xl font-bold tabular-nums">
              $<LivePrice symbol={t.symbol} price={q.price} />
            </span>
            <LiveMove symbol={t.symbol} changePct={q.changePct} className="font-display text-xl font-semibold" />
            <LiveChange symbol={t.symbol} change={q.change} className="text-steel" />
          </div>
          <p className="text-xs text-steel">Delayed 15 min. Sample prices.</p>
        </header>

        <StockActions symbol={t.symbol} price={q.price} />
        <PartnerLinks placement="stock" symbol={t.symbol} title={`Trade ${t.symbol}`} />

        <Panel className="p-4">
          <PriceChart symbol={t.symbol} closes={history.closes} markers={history.markers} />
        </Panel>

        <section aria-labelledby="why" className="rounded-panel border border-signal/40 bg-glass p-4">
          <SectionTitle id="why">Why it&apos;s moving</SectionTitle>
          {why ? (
            <div className="mt-2 space-y-2 text-sm">
              <p>
                <Link href={`/events/${why.slug}`} className="font-semibold hover:text-signal">{why.title}</Link>
              </p>
              <WhyExplainer symbol={t.symbol} />
              <p className="text-xs text-steel">Based on {why.sources.length} sources: {why.sources.slice(0, 3).map((s) => s.name).join(", ")}.</p>
            </div>
          ) : (
            <p className="mt-2 text-sm text-steel">
              No clear catalyst. We didn&apos;t find news in the last 48 hours that explains today&apos;s {formatPct(q.changePct)} move;
              it may be following the market or its sector.
            </p>
          )}
        </section>

        <section aria-labelledby="stats" className="space-y-3">
          <SectionTitle id="stats">Key stats</SectionTitle>
          <StatGrid
            cols={3}
            items={[
              { label: "Market cap", value: formatMarketCap(t.marketCap) },
              { label: "P/E", value: t.pe ?? "n/a" },
              { label: "EPS", value: t.eps !== null ? `$${t.eps.toFixed(2)}` : "n/a" },
              { label: "Revenue growth", value: t.revenueGrowth !== null ? formatPct(t.revenueGrowth, 1) : "n/a" },
              { label: "Average volume", value: formatCompact(t.avgVolume) },
              { label: "Beta", value: t.beta.toFixed(2) },
              { label: "Dividend yield", value: t.dividendYield ? `${t.dividendYield.toFixed(2)}%` : "None" },
              { label: "Volume today", value: `${q.relVolume.toFixed(1)}× usual` },
              { label: "Next earnings", value: earnings ? shortDate(earnings) : "n/a" },
            ]}
          />
          <div>
            <p className="mb-1 text-xs text-steel">52-week range</p>
            <div className="relative h-2 rounded-full bg-glass-raised" role="img" aria-label={`52-week range ${formatPrice(q.low52)} to ${formatPrice(q.high52)}; now ${Math.round(rangePct)}% of the way up.`}>
              <span className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-signal" style={{ left: `${Math.min(100, Math.max(0, rangePct))}%` }} />
            </div>
            <p className="mt-1 flex justify-between text-xs tabular-nums text-steel">
              <span>{formatPrice(q.low52)}</span>
              <span>{formatPrice(q.high52)}</span>
            </p>
          </div>
        </section>

        <section aria-labelledby="history">
          <SectionTitle id="history" className="mb-2">Event history</SectionTitle>
          {events.length === 0 ? (
            <p className="text-sm text-steel">No events in the database have moved {t.symbol} yet.</p>
          ) : (
            <ol className="hairline border-y border-gridline">
              {events.map((e) => {
                const move = e.tickers.find((x) => x.symbol === t.symbol)!.movePct;
                return (
                  <li key={e.id}>
                    <Link href={`/events/${e.slug}`} className="grid grid-cols-[1fr_auto] items-center gap-3 py-3 hover:text-signal">
                      <span>
                        <TimeAgo iso={e.occurredAt} initialNow={now} className="block text-xs text-steel" />
                        <span className="text-sm">{e.title.replace(/^Sample archive:\s*/, "")}</span>
                      </span>
                      <span className={cn("text-sm tabular-nums", move >= 0 ? "text-up" : "text-down")}>
                        {move >= 0 ? "▲" : "▼"}
                        {formatPct(move, 1)}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <section aria-labelledby="peers">
          <SectionTitle id="peers" className="mb-2">Peers and sector</SectionTitle>
          <table className="w-full text-sm">
            <caption className="sr-only">Peers and sector ETF</caption>
            <thead>
              <tr className="text-xs text-steel">
                <th scope="col" className="py-1 text-left font-medium">Ticker</th>
                <th scope="col" className="py-1 text-right font-medium">Price</th>
                <th scope="col" className="py-1 text-right font-medium">Today</th>
              </tr>
            </thead>
            <tbody>
              {peers.map((p) => (
                <tr key={p.symbol} className="border-t border-gridline/60">
                  <th scope="row" className="py-2 text-left font-normal">
                    <Link href={`/stocks/${p.symbol}`} className="readout text-lg hover:text-signal">{p.symbol}</Link>
                  </th>
                  <td className="py-2 text-right tabular-nums"><LivePrice symbol={p.symbol} price={p.price} /></td>
                  <td className="py-2 text-right"><LiveMove symbol={p.symbol} changePct={p.changePct} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section aria-labelledby="community" className="space-y-3">
          <SectionTitle id="community">Community</SectionTitle>
          <Panel className="p-4">
            <BullBearVote symbol={t.symbol} bull={bull} />
          </Panel>
          {posts.length ? (
            posts.slice(0, 2).map((p) => <PostCard key={p.id} post={p} author={userById.get(p.authorId)!} now={now} />)
          ) : (
            <p className="text-sm text-steel">No posts on {t.symbol} yet.</p>
          )}
          <Chip>Not investment advice</Chip>
        </section>
      </div>
    </LiveQuotesProvider>
  );
}

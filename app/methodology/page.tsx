import type { Metadata } from "next";
import { measuredThresholds as t, sectorEtfs } from "@/config/impact";

export const metadata: Metadata = { title: "How we measure impact", description: "The method behind every measured market reaction." };

export default function MethodologyPage() {
  return (
    <article className="mx-auto max-w-2xl space-y-5 px-3 pt-6 sm:px-4">
      <h1 className="font-display text-3xl font-bold">How we measure impact</h1>
      <section className="measure space-y-2">
        <h2 className="font-display text-lg font-semibold">Event time and baseline</h2>
        <p>Each event has a time in UTC, mapped onto the exchange calendar, including holidays, half days and unscheduled closures. The baseline is the last regular-session close before the event. If the event lands during market hours, we also show the intraday move from the event to the close.</p>
      </section>
      <section className="measure space-y-2">
        <h2 className="font-display text-lg font-semibold">Windows</h2>
        <p>We measure the first session after the event, then 1, 5 and 20 trading days later. Raw return is the price divided by the baseline, minus one. Market-adjusted return subtracts the S&amp;P 500 (SPY) return over the same window. Elite members also see a beta-adjusted return that uses a 120-trading-day beta against SPY measured before the event. Every measured reaction keeps its baseline and closing prices and dates, so you can check it by hand.</p>
      </section>
      <section className="measure space-y-2">
        <h2 className="font-display text-lg font-semibold">Measured impact levels</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>5: the S&amp;P 500 moves {t.marketWidePct}% or more, either way, in the first session.</li>
          <li>4: a linked sector ETF moves {t.sectorPct}% or more after adjusting for the market, or a commodity proxy moves {t.commodityPct}% or more.</li>
          <li>3: a linked ticker moves {t.tickerPct}% or more after adjusting for the market.</li>
          <li>2: a linked ticker moves {t.tickerMinorPct}% or more after adjusting for the market.</li>
          <li>1: anything smaller.</li>
        </ul>
        <p>Predicted impact is our estimate when the news breaks. Measured impact replaces it once the first session closes.</p>
      </section>
      <section className="measure space-y-2">
        <h2 className="font-display text-lg font-semibold">Sector reactions</h2>
        <p>Sectors are measured through these ETFs: {Object.entries(sectorEtfs).map(([s, e]) => `${s} (${e})`).join(", ")}.</p>
      </section>
      <section className="measure space-y-2">
        <h2 className="font-display text-lg font-semibold">Caveats</h2>
        <p>Events overlap, and correlation isn&apos;t causation. A price can move for reasons unrelated to the event we link it to. This is information and education, not investment advice.</p>
      </section>
    </article>
  );
}

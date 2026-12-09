import "server-only";
import { historicalEvents } from "@/config/backfill";
import { jobLimits } from "@/config/jobs";
import { betaLookbackDays, exchange } from "@/config/market";
import { providerSettings } from "@/config/providers";
import { asService, type Db } from "@/lib/db";
import { addDays, exchangeDate } from "@/lib/market/calendar";
import { marketData } from "@/lib/providers";
import type { DailyBar, MarketDataProvider } from "@/lib/providers/types";
import { computeReactions, type ReactionTicker } from "@/lib/reactions/compute";
import type { AssetKind, TickerRelation } from "@/lib/types";
import { MS } from "@/lib/utils/time";

/**
 * Measured impacts (BUILD_PROMPT 11.3, 11.4). Hourly: recompute matured windows for recent events. Weekly:
 * the historical backfill. Reactions are only computed from the provider's daily bars, never typed in. On
 * demo data only sample events are measured (from simulated prices); on real data only real events are.
 */

interface EventRow {
  id: string;
  occurred_at: Date;
  is_sample: boolean;
}

async function barsFor(md: MarketDataProvider, symbols: string[], eventMs: number, nowMs: number): Promise<Record<string, DailyBar[]>> {
  const d = exchangeDate(eventMs);
  // Enough history before the event for the 120-day beta, and 20 sessions after with holiday slack.
  const from = addDays(d, -Math.ceil(betaLookbackDays * 1.6));
  const to = [addDays(d, 40), exchangeDate(nowMs)].sort()[0];
  const out: Record<string, DailyBar[]> = {};
  for (const s of symbols) out[s] = await md.getDailyBars(s, from, to);
  return out;
}

export async function measureEvent(c: Db, md: MarketDataProvider, e: EventRow, nowMs: number) {
  const t = await c.query<{ symbol: string; relation: TickerRelation; kind: AssetKind }>(
    "select et.symbol, et.relation, tk.kind from public.event_tickers et join public.tickers tk on tk.symbol = et.symbol where et.event_id = $1",
    [e.id],
  );
  const tickers: ReactionTicker[] = t.rows;
  const bars = await barsFor(md, [exchange.benchmark, ...tickers.map((x) => x.symbol)], e.occurred_at.getTime(), nowMs);
  const result = computeReactions({ eventMs: e.occurred_at.getTime(), nowMs, tickers, bars });
  for (const r of result.rows) {
    await c.query(
      `insert into public.event_impacts (event_id, symbol, "window", raw_return, adjusted_return, base_date, base_price, end_date, end_price, benchmark_return, beta, beta_adjusted_return, provider, computed_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, now())
       on conflict (event_id, symbol, "window") do update set raw_return = excluded.raw_return, adjusted_return = excluded.adjusted_return,
         base_date = excluded.base_date, base_price = excluded.base_price, end_date = excluded.end_date, end_price = excluded.end_price,
         benchmark_return = excluded.benchmark_return, beta = excluded.beta, beta_adjusted_return = excluded.beta_adjusted_return,
         provider = excluded.provider, computed_at = now()`,
      [e.id, r.symbol, r.window, r.rawPct, r.adjustedPct, r.baseDate, r.basePrice, r.endDate, r.endPrice, r.benchmarkPct, r.beta, r.betaAdjustedPct, md.id],
    );
    if (r.window === "first") await c.query("update public.event_tickers set first_move_pct = $3 where event_id = $1 and symbol = $2", [e.id, r.symbol, r.rawPct]);
  }
  if (result.measured !== null) {
    await c.query("update public.events set severity_measured = $2, impact_computed_at = now() where id = $1", [e.id, result.measured]);
  }
  return { rows: result.rows.length, measured: result.measured, missing: result.missing };
}

export async function runImpacts(nowMs = Date.now()) {
  const md = marketData();
  const events = await asService(async (c) =>
    (
      await c.query<EventRow>(
        `select id, occurred_at, is_sample from public.events
          where origin in ('ingested', 'historical', 'editorial') and is_sample = $2
            and (occurred_at >= $1 or (origin = 'historical' and impact_computed_at is null))
          order by occurred_at desc`,
        [new Date(nowMs - jobLimits.impactLookbackDays * MS.day), md.isMock],
      )
    ).rows,
  );
  let rows = 0;
  let measured = 0;
  const failures: string[] = [];
  for (const e of events) {
    try {
      const r = await asService((c) => measureEvent(c, md, e, nowMs));
      rows += r.rows;
      if (r.measured !== null) measured++;
    } catch (err) {
      failures.push(`${e.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  if (failures.length && failures.length === events.length) throw new Error(`All ${events.length} events failed. First: ${failures[0]}`);
  return { provider: md.id, events: events.length, rows, measured, failures: failures.slice(0, 5) };
}

const genericWhy: Record<string, string> = {
  conflict: "Security shocks tend to move oil, defense names and safe havens first.",
  energy: "Energy supply shocks move crude, energy shares and fuel-sensitive industries.",
  macro_rates: "Financial-system stress reprices banks, rates and the whole market.",
  trade_policy: "Trade rules change costs and sales for exposed companies and their suppliers.",
  elections: "Votes that change policy direction can move currencies, banks and the broad market.",
  health: "A health shock can hit travel and energy demand and the market's appetite for risk.",
};

/** Historical backfill (BUILD_PROMPT Appendix A). Needs real price history; skipped on demo data. */
export async function runBackfill(nowMs = Date.now()) {
  const md = marketData();
  if (!md.hasRealHistory) return { skipped: "Needs a real market-data provider (set MASSIVE_API_KEY)." };
  const historyStart = Date.parse(providerSettings.massive.historyStart);
  const done: string[] = [];
  const skipped: { slug: string; reason: string }[] = [];
  for (const h of historicalEvents) {
    if (Date.parse(h.occurredAt) < historyStart) {
      skipped.push({ slug: h.slug, reason: "Before the provider's history; needs a one-time index source." });
      continue;
    }
    const r = await asService(async (c) => {
      const ev = await c.query<EventRow>(
        `insert into public.events (slug, title, summary, why_it_matters, category, event_type, region, countries, severity_predicted, status, occurred_at, is_sample, origin, human_impact_note)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'confirmed', $10, false, 'historical', $11)
         on conflict (slug) do update set occurred_at = excluded.occurred_at
         returning id, occurred_at, is_sample`,
        [h.slug, h.title, `${h.title}. The reactions shown are computed from daily closing prices around the event.`, genericWhy[h.category] ?? "Measured reactions show which assets moved most.", h.category, "Historical event", h.region, h.countries, h.severity, h.occurredAt, h.note ?? null],
      );
      const e = ev.rows[0];
      for (const t of h.tickers) {
        await c.query(
          "insert into public.event_tickers (event_id, symbol, relation, confidence) select $1, $2, $3, 1 where exists (select 1 from public.tickers where symbol = $2) on conflict do nothing",
          [e.id, t.symbol, t.relation],
        );
      }
      return measureEvent(c, md, e, nowMs);
    });
    if (r.measured === null) skipped.push({ slug: h.slug, reason: `No bars around the event (${r.missing.join(", ")})` });
    else done.push(h.slug);
  }
  return { measured: done.length, skipped };
}

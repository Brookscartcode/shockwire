import "server-only";
import { archiveAccess, plans, type PlanId } from "@/config/plans";
import { search as searchConfig } from "@/config/search";
import { asAnon, hasDatabase } from "@/lib/db";
import { getWorld, tickerBySymbol } from "@/lib/providers/mock/world";
import type { EventSearch, EventSearchResult, EventSearchRow } from "./schema";

const DAY = 86_400_000;

function windowFor(plan: PlanId): number | null {
  const days = plans[plan].limits.databaseDays;
  return Number.isFinite(days) ? days : null;
}

/** Postgres backend: websearch full text plus trigram similarity, with every filter in SQL. */
async function searchPostgres(f: EventSearch, windowDays: number | null, pageSize: number): Promise<Omit<EventSearchResult, "tookMs" | "backend">> {
  const params: unknown[] = [];
  const p = (v: unknown) => {
    params.push(v);
    return `$${params.length}`;
  };
  const where: string[] = [];
  const q = f.q?.trim();
  let rank = "0";
  if (q) {
    const qp = p(q);
    const up = p(q.toUpperCase());
    where.push(`(
      e.search @@ websearch_to_tsquery('english', ${qp})
      or ${qp} <% e.title
      or exists (select 1 from public.event_tickers x where x.event_id = e.id and x.symbol = ${up})
      or ${up} = any (e.countries)
      or exists (select 1 from public.stories s where s.id = e.story_id and s.title ilike '%' || ${qp} || '%')
    )`);
    rank = `(ts_rank(m.search, websearch_to_tsquery('english', ${qp})) + word_similarity(${qp}, m.title)
      + case when exists (select 1 from public.event_tickers x where x.event_id = m.id and x.symbol = ${up}) then 1 else 0 end)`;
  }
  if (f.category) where.push(`e.category = ${p(f.category)}`);
  if (f.region) where.push(`e.region = ${p(f.region)}`);
  if (f.country) where.push(`${p(f.country)} = any (e.countries)`);
  if (f.status) where.push(`e.status = ${p(f.status)}`);
  if (f.minImpact > 1) where.push(`coalesce(e.severity_measured, e.severity_predicted) >= ${p(f.minImpact)}`);
  if (f.from) where.push(`e.occurred_at >= ${p(f.from)}::date`);
  if (f.to) where.push(`e.occurred_at < (${p(f.to)}::date + 1)`);
  if (f.ticker) where.push(`exists (select 1 from public.event_tickers x where x.event_id = e.id and x.symbol = ${p(f.ticker)})`);
  if (f.sector) {
    where.push(`exists (select 1 from public.event_tickers x join public.tickers t on t.symbol = x.symbol where x.event_id = e.id and t.sector = ${p(f.sector)})`);
  }
  if (f.direction || f.minMove > 0) {
    const sign = f.direction === "up" ? "x.first_move_pct > 0 and" : f.direction === "down" ? "x.first_move_pct < 0 and" : "";
    where.push(`exists (select 1 from public.event_tickers x where x.event_id = e.id and ${sign} abs(x.first_move_pct) >= ${p(f.minMove)})`);
  }
  const gh = p(archiveAccess.greatestHitsMinImpact);
  const inWindow = windowDays === null ? "true" : `(e.occurred_at >= now() - make_interval(days => ${p(windowDays)}) or coalesce(e.severity_measured, e.severity_predicted) >= ${gh})`;
  const order =
    f.sort === "relevance" && q
      ? `${rank} desc, m.occurred_at desc`
      : f.sort === "move"
        ? "m.biggest desc nulls last, m.occurred_at desc"
        : f.sort === "impact"
          ? "m.impact desc, m.occurred_at desc"
          : "m.occurred_at desc";
  const limit = p(pageSize);
  const offset = p(f.page * pageSize);

  const sql = `
    with matched as (
      select e.*, coalesce(e.severity_measured, e.severity_predicted) as impact,
        (select max(abs(x.first_move_pct)) from public.event_tickers x where x.event_id = e.id) as biggest,
        ${inWindow} as visible,
        (e.occurred_at < now() - interval '30 days' and coalesce(e.severity_measured, e.severity_predicted) >= ${gh}) as greatest_hit
      from public.events e
      ${where.length ? `where ${where.join(" and ")}` : ""}
    ), stats as (
      select count(*) filter (where visible) as total, count(*) filter (where not visible) as locked from matched
    )
    select s.total, s.locked, r.*
    from stats s
    left join lateral (
      select m.id, m.slug, m.title, m.category, m.region, m.countries, m.occurred_at, m.severity_predicted, m.severity_measured,
        m.status, m.is_sample, m.greatest_hit,
        (select coalesce(json_agg(json_build_object('symbol', t.symbol, 'movePct', t.first_move_pct)), '[]')
           from (select symbol, first_move_pct from public.event_tickers x where x.event_id = m.id order by abs(x.first_move_pct) desc nulls last limit 3) t) as tickers
      from matched m
      where m.visible
      order by ${order}
      limit ${limit} offset ${offset}
    ) r on true`;

  return asAnon(async (c) => {
    await c.query("select set_config('pg_trgm.word_similarity_threshold', $1, true)", [String(searchConfig.wordSimilarity)]);
    const { rows } = await c.query(sql, params);
    const out: EventSearchRow[] = rows
      .filter((r) => r.id)
      .map((r) => ({
        id: r.id,
        slug: r.slug,
        title: r.title,
        category: r.category,
        region: r.region,
        countries: r.countries,
        occurredAt: new Date(r.occurred_at).toISOString(),
        severityPredicted: r.severity_predicted,
        severityMeasured: r.severity_measured,
        status: r.status,
        isSample: r.is_sample,
        greatestHit: r.greatest_hit,
        tickers: (r.tickers as { symbol: string; movePct: string | number | null }[]).map((t) => ({ symbol: t.symbol, movePct: Number(t.movePct ?? 0) })),
      }));
    return { rows: out, total: Number(rows[0]?.total ?? 0), lockedCount: Number(rows[0]?.locked ?? 0), windowDays };
  });
}

/** In-memory backend over the mock world, for running without a database. Same filters, simpler text match. */
function searchMemory(f: EventSearch, windowDays: number | null, now: number, pageSize: number): Omit<EventSearchResult, "tookMs" | "backend"> {
  const world = getWorld(now);
  const q = f.q?.trim().toLowerCase();
  const impact = (e: (typeof world.events)[number]) => e.severityMeasured ?? e.severityPredicted;
  const matched = world.events.filter((e) => {
    if (q) {
      const hit =
        e.title.toLowerCase().includes(q) ||
        e.summary.toLowerCase().includes(q) ||
        e.tickers.some((t) => t.symbol.toLowerCase() === q) ||
        e.countries.some((c) => c.toLowerCase() === q);
      if (!hit) return false;
    }
    if (f.category && e.category !== f.category) return false;
    if (f.region && e.region !== f.region) return false;
    if (f.country && !e.countries.includes(f.country)) return false;
    if (f.status && e.baseStatus !== f.status) return false;
    if (impact(e) < f.minImpact) return false;
    if (f.from && Date.parse(e.occurredAt) < Date.parse(f.from)) return false;
    if (f.to && Date.parse(e.occurredAt) >= Date.parse(f.to) + DAY) return false;
    if (f.ticker && !e.tickers.some((t) => t.symbol === f.ticker)) return false;
    if (f.sector && !e.tickers.some((t) => tickerBySymbol.get(t.symbol)?.sector === f.sector)) return false;
    if (f.direction || f.minMove > 0) {
      const ok = e.tickers.some(
        (t) => (f.direction === "up" ? t.movePct > 0 : f.direction === "down" ? t.movePct < 0 : true) && Math.abs(t.movePct) >= f.minMove,
      );
      if (!ok) return false;
    }
    return true;
  });
  const old = (e: (typeof world.events)[number]) => now - Date.parse(e.occurredAt) > 30 * DAY;
  const visible = (e: (typeof world.events)[number]) =>
    windowDays === null || now - Date.parse(e.occurredAt) <= windowDays * DAY || impact(e) >= archiveAccess.greatestHitsMinImpact;
  const biggest = (e: (typeof world.events)[number]) => Math.max(0, ...e.tickers.map((t) => Math.abs(t.movePct)));
  const shown = matched.filter(visible).sort((a, b) =>
    f.sort === "move" ? biggest(b) - biggest(a) : f.sort === "impact" ? impact(b) - impact(a) || Date.parse(b.occurredAt) - Date.parse(a.occurredAt) : Date.parse(b.occurredAt) - Date.parse(a.occurredAt),
  );
  const page = shown.slice(f.page * pageSize, (f.page + 1) * pageSize);
  return {
    rows: page.map((e) => ({
      id: e.id,
      slug: e.slug,
      title: e.title,
      category: e.category,
      region: e.region,
      countries: e.countries,
      occurredAt: e.occurredAt,
      severityPredicted: e.severityPredicted,
      severityMeasured: e.severityMeasured,
      status: e.baseStatus,
      isSample: e.isSample,
      greatestHit: old(e) && impact(e) >= archiveAccess.greatestHitsMinImpact,
      tickers: [...e.tickers].sort((a, b) => Math.abs(b.movePct) - Math.abs(a.movePct)).slice(0, 3).map((t) => ({ symbol: t.symbol, movePct: t.movePct })),
    })),
    total: shown.length,
    lockedCount: matched.length - shown.length,
    windowDays,
  };
}

/** `pageSize` overrides the page size, for CSV export. */
export async function searchEvents(f: EventSearch, opts: { plan: PlanId; now: number; pageSize?: number }): Promise<EventSearchResult> {
  const pageSize = opts.pageSize ?? archiveAccess.pageSize;
  const t0 = performance.now();
  const windowDays = windowFor(opts.plan);
  if (hasDatabase()) {
    const r = await searchPostgres(f, windowDays, pageSize);
    return { ...r, tookMs: Math.round(performance.now() - t0), backend: "postgres" };
  }
  const r = searchMemory(f, windowDays, opts.now, pageSize);
  return { ...r, tookMs: Math.round(performance.now() - t0), backend: "memory" };
}

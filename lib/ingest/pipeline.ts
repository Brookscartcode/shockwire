import "server-only";
import { createHash } from "node:crypto";
import { clustering, confirmation, ingest, unknownSourceTier } from "@/config/ingest";
import { regions } from "@/config/feed";
import { asService, type Db } from "@/lib/db";
import { notifyEvents, type EventNotice } from "@/lib/notifications/fanout";
import { news } from "@/lib/providers";
import type { NewsArticle } from "@/lib/providers/types";
import type { AssetKind } from "@/lib/types";
import { MS } from "@/lib/utils/time";
import { classifyArticles } from "./classify";
import { clusterArticles, pickStory, proposeStories, type CandidateEvent, type CandidateStory } from "./cluster";
import { isEventWorthy } from "./validate";
import type { ClassifiedArticle, IngestArticle, KnownTickers } from "./types";

/**
 * The ingestion job (BUILD_PROMPT 11.3): fetch → store headlines → classify → cluster into events and
 * stories → upsert → notify. Idempotent: articles are unique per provider, events are matched by cluster
 * key, and notifications by dedupe key.
 */

export interface IngestReport {
  provider: string;
  fetched: number;
  stored: number;
  classified: number;
  eventWorthy: number;
  eventsCreated: number;
  eventsUpdated: number;
  storiesCreated: number;
  droppedTickers: number;
  notifications: number;
}

function slugify(s: string): string {
  return s.toLowerCase().replace(/^sample:\s*/, "").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 60);
}

function shortHash(s: string): string {
  return createHash("sha256").update(s).digest("hex").slice(0, 8);
}

async function knownTickers(c: Db): Promise<KnownTickers> {
  const r = await c.query<{ symbol: string; kind: AssetKind; sector: string }>("select symbol, kind, sector from public.tickers where is_active");
  return new Map(r.rows.map((t) => [t.symbol, t]));
}

/** Map a publisher to a sources row, adding unknown publishers at the lowest tier. */
async function resolveSource(c: Db, a: NewsArticle, cache: Map<string, { id: string; tier: number; name: string }>) {
  const key = (a.source_domain || a.source).toLowerCase();
  const hit = cache.get(key);
  if (hit) return hit;
  const found = await c.query<{ id: string; reputation_tier: number; name: string }>(
    "select id, reputation_tier, name from public.sources where domain = $1 or id = $2 or lower(name) = lower($3) limit 1",
    [a.source_domain ?? null, slugify(a.source), a.source],
  );
  let row = found.rows[0];
  if (!row) {
    const ins = await c.query<{ id: string; reputation_tier: number; name: string }>(
      `insert into public.sources (id, name, domain, reputation_tier, is_fictional) values ($1, $2, $3, $4, $5)
       on conflict (id) do update set name = public.sources.name returning id, reputation_tier, name`,
      [slugify(a.source_domain || a.source) || `src-${shortHash(a.source)}`, a.source.slice(0, 120), a.source_domain ?? null, unknownSourceTier, Boolean(a.is_sample)],
    );
    row = ins.rows[0];
  }
  const v = { id: row.id, tier: row.reputation_tier, name: row.name };
  cache.set(key, v);
  return v;
}

/** Confirmed when enough independent, reputable publishers carry it (BUILD_PROMPT 12). */
export function statusFor(sourceTiers: Map<string, number>): "confirmed" | "developing" {
  const good = [...sourceTiers.values()].filter((t) => t <= confirmation.maxTier).length;
  return good >= confirmation.minSources ? "confirmed" : "developing";
}

export async function runIngest(nowMs = Date.now()): Promise<IngestReport> {
  const provider = news();
  const report: IngestReport = { provider: provider.id, fetched: 0, stored: 0, classified: 0, eventWorthy: 0, eventsCreated: 0, eventsUpdated: 0, storiesCreated: 0, droppedTickers: 0, notifications: 0 };

  // 1. Fetch since the cursor and store new headlines.
  const { articles, known } = await asService(async (c) => {
    const known = await knownTickers(c);
    const cur = await c.query<{ last_published_at: Date | null }>("select last_published_at from public.ingest_cursors where provider = $1", [provider.id]);
    const since = cur.rows[0]?.last_published_at?.toISOString() ?? new Date(nowMs - ingest.firstRunLookbackHours * MS.hour).toISOString();
    const fetched = await provider.latest({ since, limit: ingest.fetchLimit });
    report.fetched = fetched.length;
    const sources = new Map<string, { id: string; tier: number; name: string }>();
    const fresh: IngestArticle[] = [];
    let maxPublished = since;
    for (const a of fetched) {
      if (a.published_at > maxPublished) maxPublished = a.published_at;
      // Only symbols in our tickers table are ever stored (BUILD_PROMPT 14, Phase 5).
      const tags = [...new Set((a.tickers ?? []).map((t) => t.toUpperCase()))];
      const knownTags = tags.filter((t) => known.has(t));
      report.droppedTickers += tags.length - knownTags.length;
      const src = await resolveSource(c, a, sources);
      const id = `${provider.id}:${a.id}`;
      const r = await c.query(
        `insert into public.news_articles (id, provider, provider_article_id, source_id, url, title, published_at, provider_tickers, is_sample)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9) on conflict (provider, provider_article_id) do nothing`,
        [id, provider.id, a.id, src.id, a.url || null, a.title.slice(0, 500), a.published_at, knownTags, Boolean(a.is_sample) || provider.isMock],
      );
      if (!r.rowCount) continue;
      fresh.push({
        id,
        sourceId: src.id,
        sourceName: src.name,
        sourceTier: src.tier,
        url: a.url || null,
        title: a.title,
        snippet: a.snippet ?? "",
        publishedAt: a.published_at,
        providerTickers: knownTags,
        entities: (a.entities ?? []).filter((e) => known.has(e.symbol.toUpperCase())),
        isSample: Boolean(a.is_sample) || provider.isMock,
      });
    }
    await c.query(
      `insert into public.ingest_cursors (provider, last_published_at, updated_at) values ($1, $2, now())
       on conflict (provider) do update set last_published_at = greatest(public.ingest_cursors.last_published_at, excluded.last_published_at), updated_at = now()`,
      [provider.id, maxPublished],
    );
    report.stored = fresh.length;
    // Pick up anything a previous run stored but didn't get to classify (headline and tags only).
    if (fresh.length < ingest.maxClassifyPerRun) {
      const left = await c.query(
        `select a.id, a.source_id, s.name, s.reputation_tier, a.url, a.title, a.published_at, a.provider_tickers, a.is_sample
           from public.news_articles a join public.sources s on s.id = a.source_id
          where a.classified_at is null and a.fetched_at > now() - interval '1 day' and a.id <> all($1)
          order by a.published_at limit $2`,
        [fresh.map((f) => f.id), ingest.maxClassifyPerRun - fresh.length],
      );
      for (const r of left.rows) {
        fresh.push({ id: r.id, sourceId: r.source_id, sourceName: r.name, sourceTier: r.reputation_tier, url: r.url, title: r.title, snippet: "", publishedAt: r.published_at.toISOString(), providerTickers: r.provider_tickers, entities: [], isSample: r.is_sample });
      }
    }
    return { articles: fresh.slice(0, ingest.maxClassifyPerRun), known };
  });
  if (!articles.length) return report;

  // 2. Classify outside a transaction (model calls can be slow).
  const classified = await classifyArticles(articles, known);
  report.classified = classified.length;

  // 3. Cluster, upsert and notify in one transaction.
  const notices = await asService(async (c) => {
    for (const a of classified) {
      await c.query(
        "update public.news_articles set classified_at = now(), market_relevant = $2, classification = $3, model = $4, prompt_version = $5 where id = $1",
        [a.id, a.c.market_relevant, a.c, a.model, a.promptVersion],
      );
    }
    const worthy = classified.filter((a) => isEventWorthy(a.c));
    report.eventWorthy = worthy.length;
    if (!worthy.length) return [];

    const oldest = Math.min(...worthy.map((a) => Date.parse(a.publishedAt)));
    const cand = await c.query(
      `select e.id, e.cluster_key, e.category, e.region, e.title, e.occurred_at, e.story_id,
              coalesce(array_agg(t.symbol) filter (where t.symbol is not null), '{}') as tickers
         from public.events e left join public.event_tickers t on t.event_id = e.id
        where e.origin = 'ingested' and e.occurred_at >= $1
        group by e.id`,
      [new Date(oldest - clustering.eventWindowHours * MS.hour)],
    );
    const existing: CandidateEvent[] = cand.rows.map((r) => ({ id: r.id, clusterKey: r.cluster_key, category: r.category, region: r.region, tickers: r.tickers, title: r.title, occurredAt: r.occurred_at.toISOString(), storyId: r.story_id }));
    const { assignments, created } = clusterArticles(worthy, existing);

    // Group articles per final event id.
    const byEvent = new Map<string, ClassifiedArticle[]>();
    for (const a of worthy) {
      const id = assignments.get(a.id)!;
      byEvent.set(id, [...(byEvent.get(id) ?? []), a]);
    }

    const out: EventNotice[] = [];
    const storyRows = await c.query(
      `select s.id, s.category, s.region, s.assets_to_watch, max(e.occurred_at) as last_event_at,
              coalesce(array_agg(distinct t.symbol) filter (where t.symbol is not null), '{}') as tickers
         from public.stories s join public.events e on e.story_id = s.id left join public.event_tickers t on t.event_id = e.id
        where e.occurred_at >= $1 group by s.id`,
      [new Date(nowMs - clustering.storyWindowDays * MS.day)],
    );
    const stories: (CandidateStory & { title?: string })[] = storyRows.rows.map((r) => ({ id: r.id, category: r.category, region: r.region, tickers: [...new Set([...r.tickers, ...r.assets_to_watch])], lastEventAt: r.last_event_at.toISOString() }));

    for (const [eventKey, arts] of byEvent) {
      arts.sort((x, y) => Date.parse(x.publishedAt) - Date.parse(y.publishedAt));
      const lead = arts.reduce((best, a) => (a.c.severity > best.c.severity ? a : best), arts[0]);
      const isNew = eventKey.startsWith("new:");
      let eventId = eventKey;
      const tickers = new Map<string, { relation: string; confidence: number }>();
      for (const a of arts) for (const t of a.c.tickers) if ((tickers.get(t.symbol)?.confidence ?? -1) < t.confidence) tickers.set(t.symbol, { relation: t.relation, confidence: t.confidence });

      if (isNew) {
        const first = created.get(eventKey)![0];
        const slug = `${slugify(first.title) || "event"}-${shortHash(first.id)}`;
        const ins = await c.query<{ id: string }>(
          `insert into public.events (slug, title, summary, why_it_matters, category, event_type, region, countries, severity_predicted, status, occurred_at, is_sample, origin, cluster_key, model, prompt_version)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'developing', $10, $11, 'ingested', $12, $13, $14)
           on conflict (slug) do update set updated_at = now() returning id`,
          [slug, first.title.slice(0, 200), lead.c.summary, lead.c.why_it_matters, lead.c.category, lead.c.event_type, lead.c.region, lead.c.countries, lead.c.severity, first.publishedAt, arts.some((a) => a.isSample), lead.c.cluster_key, lead.model, lead.promptVersion],
        );
        eventId = ins.rows[0].id;
        report.eventsCreated++;
      } else {
        await c.query("update public.events set severity_predicted = greatest(severity_predicted, $2) where id = $1", [eventId, lead.c.severity]);
        report.eventsUpdated++;
      }

      for (const [symbol, t] of tickers) {
        await c.query(
          `insert into public.event_tickers (event_id, symbol, relation, confidence) values ($1, $2, $3, $4)
           on conflict (event_id, symbol) do update set confidence = greatest(public.event_tickers.confidence, excluded.confidence)`,
          [eventId, symbol, t.relation, t.confidence],
        );
      }
      for (const a of arts) {
        await c.query(
          `insert into public.event_articles (event_id, source_id, title, url, published_at) values ($1, $2, $3, $4, $5) on conflict do nothing`,
          [eventId, a.sourceId, a.title.slice(0, 300), a.url, a.publishedAt],
        );
        await c.query("update public.news_articles set event_id = $2 where id = $1", [a.id, eventId]);
      }

      // Status from every distinct publisher on the event so far.
      const src = await c.query<{ id: string; reputation_tier: number }>(
        "select s.id, s.reputation_tier from public.event_articles ea join public.sources s on s.id = ea.source_id where ea.event_id = $1",
        [eventId],
      );
      const status = statusFor(new Map(src.rows.map((r) => [r.id, r.reputation_tier])));
      const ev = await c.query<{ slug: string; title: string; severity_predicted: number; story_id: string | null; status: string; region: string; category: string }>(
        "update public.events set status = case when status = 'confirmed' then status else $2 end where id = $1 returning slug, title, severity_predicted, story_id, status, region, category",
        [eventId, status],
      );
      const row = ev.rows[0];

      // Story: keep an existing one, otherwise attach to a fitting recent story.
      let storyId = row.story_id;
      const allTickers = (await c.query<{ symbol: string }>("select symbol from public.event_tickers where event_id = $1", [eventId])).rows.map((r) => r.symbol);
      let addedToStory = false;
      if (!storyId) {
        storyId = pickStory({ id: eventId, clusterKey: null, category: row.category, region: row.region, tickers: allTickers, title: row.title, occurredAt: new Date(nowMs).toISOString(), storyId: null }, stories, nowMs);
        if (storyId) {
          await c.query("update public.events set story_id = $2 where id = $1", [eventId, storyId]);
          addedToStory = true;
        }
      }
      const storyTitle = storyId ? ((await c.query<{ title: string }>("select title from public.stories where id = $1", [storyId])).rows[0]?.title ?? null) : null;
      out.push({ id: eventId, slug: row.slug, title: row.title, severity: row.severity_predicted, tickers: allTickers, storyId: addedToStory ? storyId : null, storyTitle, isNew });
    }

    // New stories from groups of unstoried ingested events.
    const loose = await c.query(
      `select e.id, e.cluster_key, e.category, e.region, e.title, e.occurred_at, coalesce(array_agg(t.symbol) filter (where t.symbol is not null), '{}') as tickers
         from public.events e left join public.event_tickers t on t.event_id = e.id
        where e.origin = 'ingested' and e.story_id is null and e.occurred_at >= $1 group by e.id order by e.occurred_at`,
      [new Date(nowMs - clustering.storyWindowDays * MS.day)],
    );
    const groups = proposeStories(loose.rows.map((r) => ({ id: r.id, clusterKey: r.cluster_key, category: r.category, region: r.region, tickers: r.tickers, title: r.title, occurredAt: r.occurred_at.toISOString(), storyId: null })));
    for (const g of groups) {
      const counts = new Map<string, number>();
      for (const e of g) for (const t of e.tickers) counts.set(t, (counts.get(t) ?? 0) + 1);
      const assets = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([s]) => s);
      const regionLabel = regions.find((r) => r.id === g[0].region)?.label ?? "Global";
      const lead = await c.query<{ event_type: string; is_sample: boolean }>("select event_type, is_sample from public.events where id = $1", [g[0].id]);
      const title = `${lead.rows[0].event_type}: ${regionLabel} (${assets.slice(0, 2).join(", ")})`;
      const id = `st-${shortHash(g.map((e) => e.id).join(","))}`;
      await c.query(
        `insert into public.stories (id, slug, title, summary, assets_to_watch, origin, category, region)
         values ($1, $2, $3, $4, $5, 'ingested', $6, $7) on conflict (id) do nothing`,
        [id, `${slugify(title)}-${id.slice(3)}`, title.slice(0, 120), `${lead.rows[0].is_sample ? "Sample story. " : ""}Related events grouped automatically by category, region and the assets they move.`, assets, g[0].category, g[0].region],
      );
      await c.query("update public.events set story_id = $2 where id = any($1) and story_id is null", [g.map((e) => e.id), id]);
      report.storiesCreated++;
    }
    return out;
  });

  if (notices.length) {
    const delivered = await asService((c) => notifyEvents(c, notices));
    report.notifications = delivered.created;
  }
  return report;
}

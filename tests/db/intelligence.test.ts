import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, connect, createUser, url } from "./helpers";

// lib/db reads DATABASE_URL lazily; point it at the test database and force the demo providers.
if (url) process.env.DATABASE_URL = url;
process.env.PROVIDERS = "mock";
delete process.env.ANTHROPIC_API_KEY;

const { runIngest } = await import("@/lib/ingest/pipeline");
const { runJob } = await import("@/lib/jobs/runner");
const { runNamedJob } = await import("@/lib/jobs");
const { runAlerts } = await import("@/lib/jobs/market");
const { buildBriefing } = await import("@/lib/jobs/briefing");
const { asService } = await import("@/lib/db");
const { wireScenarios } = await import("@/lib/providers/mock/wire");

/** Phase 5 on demo data: ingestion end to end, the unknown-ticker rule, notifications and their RLS, jobs. */
describe.skipIf(!url)("intelligence", () => {
  let c: pg.Client;
  let alice: string;
  let bob: string;

  beforeAll(async () => {
    c = await connect();
    alice = await createUser(c, "alice-intel@example.test");
    bob = await createUser(c, "bob-intel@example.test");
    // Alice watches every ticker the sample wire uses, so each new event notifies her.
    const wl = (await c.query<{ id: string }>("select id from public.watchlists where user_id = $1 and is_default", [alice])).rows[0].id;
    for (const s of new Set(wireScenarios.flatMap((x) => x.tickers))) await c.query("insert into public.watchlist_items (watchlist_id, symbol) values ($1, $2) on conflict do nothing", [wl, s]);
    await c.query("update public.notification_prefs set high_impact = false where user_id = $1", [bob]);
  });
  afterAll(async () => {
    await c.end();
  });

  it("turns sample headlines into sample events with known tickers only", async () => {
    const r = await runIngest();
    expect(r.provider).toBe("mock");
    expect(r.stored).toBeGreaterThan(0);
    expect(r.eventsCreated).toBeGreaterThan(0);
    const ev = await c.query("select id, is_sample, origin, status from public.events where origin = 'ingested'");
    expect(ev.rows.length).toBe(r.eventsCreated);
    expect(ev.rows.every((e) => e.is_sample)).toBe(true);
    const unknownArticleTags = await c.query(
      "select a.id from public.news_articles a, unnest(a.provider_tickers) s where not exists (select 1 from public.tickers t where t.symbol = s)",
    );
    expect(unknownArticleTags.rowCount).toBe(0);
    const classified = await c.query("select (classification->'tickers') as t from public.news_articles where classification is not null");
    for (const row of classified.rows) for (const t of row.t as { symbol: string }[]) expect((await c.query("select 1 from public.tickers where symbol = $1", [t.symbol])).rowCount).toBe(1);
    const articles = await c.query("select count(*)::int as n from public.event_articles ea join public.events e on e.id = ea.event_id where e.origin = 'ingested'");
    expect(articles.rows[0].n).toBeGreaterThan(0);
  });

  it("is idempotent: running again adds no duplicate events", async () => {
    const before = (await c.query<{ n: number }>("select count(*)::int as n from public.events where origin = 'ingested'")).rows[0].n;
    await runIngest(); // classifies leftovers into the same clusters
    const r = await runIngest();
    expect(r.stored).toBe(0);
    const after = (await c.query<{ n: number }>("select count(*)::int as n from public.events where origin = 'ingested'")).rows[0].n;
    // Leftover articles may join existing events but never duplicate a cluster key in the window.
    const dupes = await c.query("select cluster_key from public.events where origin = 'ingested' group by cluster_key having count(*) > 1");
    expect(dupes.rowCount).toBe(0);
    expect(after).toBeGreaterThanOrEqual(before);
  });

  it("notifies watchlist owners once per event, and RLS keeps notifications private", async () => {
    const mine = await c.query("select kind, dedupe_key from public.notifications where user_id = $1", [alice]);
    expect(mine.rowCount).toBeGreaterThan(0);
    expect(new Set(mine.rows.map((r) => r.dedupe_key)).size).toBe(mine.rowCount);
    expect(mine.rows.some((r) => r.kind === "watchlist_event")).toBe(true);

    await as(c, bob, async () => {
      const seen = await c.query("select id from public.notifications where user_id = $1", [alice]);
      expect(seen.rowCount).toBe(0);
    });
    await as(c, alice, async () => {
      const own = await c.query("select id from public.notifications");
      expect(own.rowCount).toBe(mine.rowCount);
      await c.query("update public.notifications set read_at = now()");
    });
    await as(c, alice, async () => {
      await expect(c.query("update public.notifications set title = 'x'")).rejects.toThrow(/permission denied/);
    });
    await as(c, null, async () => {
      expect((await c.query("select id from public.notifications")).rowCount).toBe(0);
    });
  });

  it("lets owners manage only their own push subscriptions", async () => {
    const insert = "insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, $2, $3, $4)";
    await as(c, alice, async () => {
      await c.query(insert, [alice, "https://push.example/a", "k".repeat(20), "a".repeat(10)]);
      expect((await c.query("select 1 from public.push_subscriptions")).rowCount).toBe(1);
    });
    await as(c, alice, async () => {
      await expect(c.query(insert, [bob, "https://push.example/b", "k".repeat(20), "a".repeat(10)])).rejects.toThrow(/row-level security/);
    });
  });

  it("hides the raw classification from clients", async () => {
    await as(c, null, async () => {
      await expect(c.query("select classification from public.news_articles limit 1")).rejects.toThrow(/permission denied/);
    });
    await as(c, null, async () => {
      expect((await c.query("select title from public.news_articles limit 1")).rowCount).toBe(1);
    });
  });

  it("fires a crossed price alert once, then cools down", async () => {
    await c.query("insert into public.alerts (user_id, kind, symbol, condition, threshold) values ($1, 'price', 'SPY', 'above', 1)", [alice]);
    const first = await runAlerts();
    expect(first.fired).toBe(1);
    const second = await runAlerts();
    expect(second.fired).toBe(0);
    expect((await c.query("select 1 from public.notifications where user_id = $1 and kind = 'price_alert'", [alice])).rowCount).toBe(1);
  });

  it("builds one Daily Briefing per day with three events, three movers and a lesson", async () => {
    const p = await asService((db) => buildBriefing(db, "2026-12-09", Date.now()));
    expect(p.events.length).toBe(3);
    expect(p.movers.length).toBe(3);
    expect(p.lesson).not.toBeNull();
    expect(p.isSample).toBe(true);
    const again = await asService((db) => buildBriefing(db, "2026-12-09", Date.now()));
    expect(again).toEqual(p);
  });

  it("runs each job and logs it; a second copy is skipped while one is running", async () => {
    for (const job of ["movers", "impacts", "predictions", "stats", "briefing", "backfill"] as const) {
      const r = await runNamedJob(job);
      expect(r.status, `${job}: ${JSON.stringify(r.details)}`).toBe("ok");
    }
    const backfill = await c.query("select details from public.job_runs where job = 'backfill' order by id desc limit 1");
    expect(backfill.rows[0].details.skipped).toMatch(/real market-data provider/);

    await c.query("insert into public.job_runs (job) values ('ingest')");
    const skipped = await runJob("ingest", async () => ({}));
    expect(skipped.status).toBe("skipped");
    await c.query("update public.job_runs set status = 'ok' where job = 'ingest' and status = 'running'");
  });
});

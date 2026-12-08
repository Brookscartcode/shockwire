import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, commitAs, connect, createUser, url } from "./helpers";

describe.skipIf(!url)("row level security", () => {
  let c: pg.Client;
  let alice: string;
  let bob: string;
  let aliceList: string;

  beforeAll(async () => {
    c = await connect();
    alice = await createUser(c, "alice@example.test");
    bob = await createUser(c, "bob@example.test");
    aliceList = (await c.query("select id from public.watchlists where user_id = $1 and is_default", [alice])).rows[0].id;
    await commitAs(c, alice, "insert into public.watchlist_items (watchlist_id, symbol) values ($1, 'NVDA') on conflict do nothing", [aliceList]);
    await commitAs(c, alice, "insert into public.saved_events (user_id, event_id) values ($1, 'ev-001') on conflict do nothing", [alice]);
    await commitAs(c, alice, "update public.profiles set handle = 'alice' where id = $1", [alice]);
  });
  afterAll(async () => {
    await c?.end();
  });

  it("enables RLS on every public table", async () => {
    const { rows } = await c.query(
      "select relname from pg_class join pg_namespace n on n.oid = relnamespace where n.nspname = 'public' and relkind = 'r' and not relrowsecurity",
    );
    expect(rows.map((r) => r.relname)).toEqual([]);
  });

  it("creates profile rows for a new user", async () => {
    const { rows } = await c.query(
      "select (select count(*) from public.profiles where id = $1) p, (select count(*) from public.profile_private where user_id = $1) pp, (select count(*) from public.watchlists where user_id = $1 and is_default) w, (select count(*) from public.notification_prefs where user_id = $1) n",
      [bob],
    );
    expect(rows[0]).toEqual({ p: "1", pp: "1", w: "1", n: "1" });
  });

  it("lets anyone read events, tickers and public profiles", async () => {
    await as(c, null, async () => {
      expect(Number((await c.query("select count(*) from public.events")).rows[0].count)).toBeGreaterThanOrEqual(40);
      expect(Number((await c.query("select count(*) from public.tickers")).rows[0].count)).toBeGreaterThanOrEqual(150);
      expect((await c.query("select handle from public.profiles where id = $1", [alice])).rows[0].handle).toBe("alice");
    });
  });

  it("stops anonymous visitors writing anything", async () => {
    await as(c, null, async () => {
      await expect(c.query("insert into public.saved_events (user_id, event_id) values ($1, 'ev-002')", [alice])).rejects.toThrow(/row-level security/);
    });
    await as(c, null, async () => {
      await expect(c.query("insert into public.events (slug, title, summary, why_it_matters, category, event_type, region, severity_predicted, occurred_at) values ('x','x','x','x','x','x','x',1,now())")).rejects.toThrow(/row-level security/);
    });
  });

  it("keeps watchlists private to their owner", async () => {
    const own = await as(c, alice, () => c.query("select symbol from public.watchlist_items"));
    expect(own.rows.map((r) => r.symbol)).toContain("NVDA");
    const other = await as(c, bob, () => c.query("select symbol from public.watchlist_items where watchlist_id = $1", [aliceList]));
    expect(other.rows).toEqual([]);
    const lists = await as(c, bob, () => c.query("select id from public.watchlists where user_id = $1", [alice]));
    expect(lists.rows).toEqual([]);
  });

  it("stops a user writing into someone else's watchlist", async () => {
    await as(c, bob, async () => {
      await expect(c.query("insert into public.watchlist_items (watchlist_id, symbol) values ($1, 'TSLA')", [aliceList])).rejects.toThrow(/row-level security/);
    });
    const deleted = await as(c, bob, () => c.query("delete from public.watchlist_items where watchlist_id = $1", [aliceList]));
    expect(deleted.rowCount).toBe(0);
  });

  it("keeps saved events, private settings and prefs private", async () => {
    await as(c, bob, async () => {
      expect((await c.query("select * from public.saved_events where user_id = $1", [alice])).rows).toEqual([]);
      expect((await c.query("select * from public.profile_private where user_id = $1", [alice])).rows).toEqual([]);
      expect((await c.query("select * from public.notification_prefs where user_id = $1", [alice])).rows).toEqual([]);
    });
  });

  it("stops users saving as someone else", async () => {
    await as(c, bob, async () => {
      await expect(c.query("insert into public.saved_events (user_id, event_id) values ($1, 'ev-003')", [alice])).rejects.toThrow(/row-level security/);
    });
  });

  it("lets owners edit their profile but not their plan or role", async () => {
    await as(c, alice, async () => {
      await c.query("update public.profiles set bio = 'Reading the tape' where id = $1", [alice]);
      await expect(c.query("update public.profiles set plan = 'elite' where id = $1", [alice])).rejects.toThrow(/permission denied/);
    });
    await as(c, alice, async () => {
      await expect(c.query("update public.profiles set role = 'admin' where id = $1", [alice])).rejects.toThrow(/permission denied/);
    });
    const other = await as(c, bob, () => c.query("update public.profiles set bio = 'hacked' where id = $1", [alice]));
    expect(other.rowCount).toBe(0);
  });

  it("stops clients writing stats or reference data", async () => {
    const stats = await as(c, alice, () => c.query("update public.user_stats set xp = 999999 where user_id = $1", [alice]));
    expect(stats.rowCount).toBe(0);
    const events = await as(c, alice, () => c.query("update public.events set severity_predicted = 5"));
    expect(events.rowCount).toBe(0);
  });

  it("allows one prediction vote, only before resolution, and hides who voted", async () => {
    const pid = (await c.query("select id from public.predictions where outcome is null and resolves_at > now() limit 1")).rows[0].id;
    await commitAs(c, alice, "insert into public.prediction_votes (user_id, prediction_id, vote) values ($1, $2, 'yes') on conflict do nothing", [alice, pid]);
    await as(c, alice, async () => {
      await expect(c.query("update public.prediction_votes set vote = 'no' where user_id = $1", [alice])).resolves.toMatchObject({ rowCount: 0 });
    });
    const seen = await as(c, bob, () => c.query("select * from public.prediction_votes where prediction_id = $1", [pid]));
    expect(seen.rows).toEqual([]);
    const tally = await as(c, bob, () => c.query("select * from public.prediction_tallies(array[$1])", [pid]));
    expect(Number(tally.rows[0].total_votes)).toBeGreaterThanOrEqual(1);

    await c.query("update public.predictions set outcome = 'yes' where id = $1", [pid]);
    await as(c, bob, async () => {
      await expect(c.query("insert into public.prediction_votes (user_id, prediction_id, vote) values ($1, $2, 'no')", [bob, pid])).rejects.toThrow(/row-level security/);
    });
    await c.query("update public.predictions set outcome = null where id = $1", [pid]);
  });

  it("hides auth tables from API roles", async () => {
    await as(c, alice, async () => {
      await expect(c.query("select email from auth.users")).rejects.toThrow(/permission denied/);
    });
  });

  it("deletes everything a user owns when the user is deleted", async () => {
    const temp = await createUser(c, "temp@example.test");
    await commitAs(c, temp, "insert into public.saved_events (user_id, event_id) values ($1, 'ev-001')", [temp]);
    await c.query("delete from auth.users where id = $1", [temp]);
    const { rows } = await c.query("select (select count(*) from public.profiles where id = $1) p, (select count(*) from public.saved_events where user_id = $1) s", [temp]);
    expect(rows[0]).toEqual({ p: "0", s: "0" });
  });
});

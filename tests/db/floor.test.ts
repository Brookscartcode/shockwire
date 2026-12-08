import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, connect, createUser, url } from "./helpers";

/** The Floor's tables: writes go through the server (service role); RLS hides held content. */
describe.skipIf(!url)("floor row level security", () => {
  let c: pg.Client;
  let alice: string;
  let bob: string;

  beforeAll(async () => {
    c = await connect();
    alice = await createUser(c, "floor-alice@example.test");
    bob = await createUser(c, "floor-bob@example.test");
    await c.query("delete from public.posts where id in ('t-pub', 't-held')");
    await c.query("insert into public.posts (id, author_id, type, title, body, status) values ('t-pub', $1, 'idea', 'Public', 'x', 'published'), ('t-held', $1, 'idea', 'Held', 'x', 'review')", [alice]);
    await c.query("insert into public.comments (id, post_id, author_id, body, status) values ('tc-pub', 't-pub', $1, 'hi', 'published'), ('tc-held', 't-pub', $1, 'held', 'review')", [bob]);
    await c.query("insert into public.ai_reviews (post_id, user_id, verdict, payload, model, prompt_version, is_canned, visibility) values ('t-pub', $1, 'breakeven', '{}', 'test', 'v', true, 'private')", [alice]);
  });
  afterAll(async () => {
    await c?.query("delete from public.posts where id in ('t-pub', 't-held')");
    await c?.end();
  });

  it("shows held posts only to their author", async () => {
    const anon = await as(c, null, async () => (await c.query("select id from public.posts where id in ('t-pub', 't-held') order by id")).rows.map((r) => r.id));
    expect(anon).toEqual(["t-pub"]);
    const other = await as(c, bob, async () => (await c.query("select id from public.posts where id in ('t-pub', 't-held') order by id")).rows.map((r) => r.id));
    expect(other).toEqual(["t-pub"]);
    const own = await as(c, alice, async () => (await c.query("select id from public.posts where id in ('t-pub', 't-held') order by id")).rows.map((r) => r.id));
    expect(own).toEqual(["t-held", "t-pub"]);
  });

  it("shows held comments only to their author", async () => {
    const anon = await as(c, alice, async () => (await c.query("select id from public.comments where post_id = 't-pub' order by id")).rows.map((r) => r.id));
    expect(anon).toEqual(["tc-pub"]);
    const own = await as(c, bob, async () => (await c.query("select id from public.comments where post_id = 't-pub' order by id")).rows.map((r) => r.id));
    expect(own).toEqual(["tc-held", "tc-pub"]);
  });

  it("keeps comment counts in step through the trigger", async () => {
    const { rows } = await c.query("select comment_count from public.posts where id = 't-pub'");
    expect(rows[0].comment_count).toBe(1);
  });

  it("refuses direct post and comment writes from users", async () => {
    await expect(as(c, alice, () => c.query("insert into public.posts (author_id, type, title, body) values ($1, 'idea', 'x', 'y')", [alice]))).rejects.toThrow();
    await expect(as(c, alice, () => c.query("update public.posts set status = 'published' where id = 't-held'"))).rejects.toThrow();
    await expect(as(c, bob, () => c.query("insert into public.comments (post_id, author_id, body) values ('t-pub', $1, 'x')", [bob]))).rejects.toThrow();
    await expect(as(c, alice, () => c.query("insert into public.ai_usage (user_id, feature, period, count) values ($1, 'coach', current_date, 0)", [alice]))).rejects.toThrow();
  });

  it("lets authors delete only their own posts", async () => {
    const bobDel = await as(c, bob, async () => (await c.query("delete from public.posts where id = 't-pub'")).rowCount);
    expect(bobDel).toBe(0);
    const aliceDel = await as(c, alice, async () => (await c.query("delete from public.posts where id = 't-pub'")).rowCount);
    expect(aliceDel).toBe(1);
  });

  it("keeps private AI reviews private", async () => {
    const other = await as(c, bob, async () => (await c.query("select post_id from public.ai_reviews where post_id = 't-pub'")).rowCount);
    expect(other).toBe(0);
    const own = await as(c, alice, async () => (await c.query("select post_id from public.ai_reviews where post_id = 't-pub'")).rowCount);
    expect(own).toBe(1);
  });

  it("lets users file reports only as themselves, and hides moderation actions", async () => {
    await expect(as(c, bob, () => c.query("insert into public.reports (reporter_id, target_type, target_id, reason) values ($1, 'post', 't-pub', 'spam')", [alice]))).rejects.toThrow();
    const ok = await as(c, bob, async () => (await c.query("insert into public.reports (reporter_id, target_type, target_id, reason) values ($1, 'post', 't-pub', 'spam')", [bob])).rowCount);
    expect(ok).toBe(1);
    const log = await as(c, alice, async () => (await c.query("select * from public.moderation_actions")).rowCount);
    expect(log).toBe(0);
  });
});

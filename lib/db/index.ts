import "server-only";
import pg from "pg";

/**
 * Postgres access. Two ways in, mirroring Supabase's API roles:
 * - asUser(claims, fn): runs as `authenticated` with the request's JWT claims, so RLS applies.
 * - asService(fn): runs as `service_role` (bypasses RLS). Only for trusted server jobs and auth.
 * On Supabase the same statements work through its pooler with the `postgres` connection string.
 */

declare global {
  var __swPool: pg.Pool | undefined;
}

export function hasDatabase(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

function pool(): pg.Pool {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  if (!globalThis.__swPool) {
    globalThis.__swPool = new pg.Pool({
      connectionString: process.env.DATABASE_URL,
      max: Number(process.env.DATABASE_POOL_MAX ?? 10),
      idleTimeoutMillis: 30_000,
    });
  }
  return globalThis.__swPool;
}

export type Db = pg.PoolClient;

export interface Claims {
  sub: string;
  email?: string;
  role: "authenticated";
}

async function run<T>(setup: (c: Db) => Promise<void>, fn: (c: Db) => Promise<T>): Promise<T> {
  const client = await pool().connect();
  try {
    await client.query("begin");
    await setup(client);
    const result = await fn(client);
    await client.query("commit");
    return result;
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/** Runs as the signed-in user. RLS policies see auth.uid() = claims.sub. */
export function asUser<T>(claims: Claims, fn: (c: Db) => Promise<T>): Promise<T> {
  return run(async (c) => {
    await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
    await c.query("set local role authenticated");
  }, fn);
}

/** Runs as an anonymous visitor. */
export function asAnon<T>(fn: (c: Db) => Promise<T>): Promise<T> {
  return run(async (c) => {
    await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ role: "anon" })]);
    await c.query("set local role anon");
  }, fn);
}

/** Trusted server work. Bypasses RLS: never pass user input through without validating it. */
export function asService<T>(fn: (c: Db) => Promise<T>): Promise<T> {
  return run(async (c) => {
    await c.query("set local role service_role");
  }, fn);
}

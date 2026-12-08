import pg from "pg";

export const url = process.env.DATABASE_URL_TEST;

export async function connect(): Promise<pg.Client> {
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  return c;
}

/** Creates a user the way the auth adapter does; the trigger builds their profile rows. */
export async function createUser(c: pg.Client, email: string): Promise<string> {
  const { rows } = await c.query<{ id: string }>(
    "insert into auth.users (email, email_confirmed_at) values ($1, now()) on conflict (email) do update set email = excluded.email returning id",
    [email],
  );
  return rows[0].id;
}

/** Runs fn as `authenticated` with Supabase-style claims, inside a transaction that's rolled back. */
export async function as<T>(c: pg.Client, userId: string | null, fn: () => Promise<T>): Promise<T> {
  await c.query("begin");
  try {
    if (userId) {
      await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: userId, role: "authenticated" })]);
      await c.query("set local role authenticated");
    } else {
      await c.query("select set_config('request.jwt.claims', '{\"role\":\"anon\"}', true)");
      await c.query("set local role anon");
    }
    return await fn();
  } finally {
    await c.query("rollback");
  }
}

/** Like `as`, but commits, for arranging data as a user. */
export async function commitAs(c: pg.Client, userId: string, sql: string, params: unknown[] = []) {
  await c.query("begin");
  try {
    await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: userId, role: "authenticated" })]);
    await c.query("set local role authenticated");
    await c.query(sql, params);
    await c.query("commit");
  } catch (e) {
    await c.query("rollback");
    throw e;
  }
}

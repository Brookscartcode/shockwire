/**
 * Local database tasks against DATABASE_URL (plain Postgres).
 *
 *   pnpm db:migrate   apply the local Supabase shim, then any new supabase/migrations/*.sql
 *   pnpm db:seed      load supabase/seed.sql
 *   pnpm db:reset     drop everything the app owns, then migrate and seed
 *
 * On a hosted Supabase project use the Supabase CLI instead (`supabase db push`, `supabase db reset`);
 * the migrations and seed are the same files.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Copy .env.example to .env.local, or export it in your shell.");
  process.exit(1);
}
if (/supabase\.(co|com)/.test(url) && process.argv[2] === "reset") {
  console.error("Refusing to reset a hosted Supabase database. Use the Supabase CLI.");
  process.exit(1);
}

const root = process.cwd();
const migrationsDir = join(root, "supabase", "migrations");

async function migrate(client: pg.Client) {
  await client.query(readFileSync(join(root, "db", "local", "supabase-shim.sql"), "utf8"));
  // Same bookkeeping table the Supabase CLI uses, so history carries over.
  await client.query(`
    create schema if not exists supabase_migrations;
    create table if not exists supabase_migrations.schema_migrations (
      version text primary key, name text, applied_at timestamptz not null default now()
    );`);
  const applied = new Set((await client.query<{ version: string }>("select version from supabase_migrations.schema_migrations")).rows.map((r) => r.version));
  const files = readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort();
  for (const f of files) {
    const [version, ...rest] = f.replace(/\.sql$/, "").split("_");
    if (applied.has(version)) continue;
    await client.query("begin");
    try {
      await client.query(readFileSync(join(migrationsDir, f), "utf8"));
      await client.query("insert into supabase_migrations.schema_migrations (version, name) values ($1, $2)", [version, rest.join("_")]);
      await client.query("commit");
      console.log(`applied ${f}`);
    } catch (e) {
      await client.query("rollback");
      throw new Error(`${f}: ${(e as Error).message}`);
    }
  }
}

async function seed(client: pg.Client) {
  await client.query(readFileSync(join(root, "supabase", "seed.sql"), "utf8"));
  console.log("seeded");
}

async function reset(client: pg.Client) {
  await client.query(`
    drop schema if exists public cascade;
    drop schema if exists supabase_migrations cascade;
    drop schema if exists auth cascade;
    create schema public;
  `);
  console.log("dropped app schemas");
}

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  const cmd = process.argv[2];
  if (cmd === "reset") {
    await reset(client);
    await migrate(client);
    await seed(client);
  } else if (cmd === "migrate") await migrate(client);
  else if (cmd === "seed") await seed(client);
  else {
    console.error("Usage: tsx scripts/db/run.mts <migrate|seed|reset>");
    process.exitCode = 1;
  }
} finally {
  await client.end();
}

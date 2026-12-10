# SHOCKWIRE

**See what the world does to the market.** A mobile-first web app that turns world events into a swipeable
feed of measured market reactions, with movers, a trading floor and a world radar.

Live demo on sample data: https://shockwire.vercel.app

It runs with no API keys: the app ships with a seeded demo world, and everything sample is marked
"Demo data". Not investment advice.

```bash
pnpm install
pnpm dev          # http://localhost:3000
```

| Command | What it does |
| --- | --- |
| `pnpm typecheck` | TypeScript, strict |
| `pnpm lint` | ESLint |
| `pnpm test` | Unit tests (Vitest) |
| `pnpm test:db` | Row-level security and search tests (needs `DATABASE_URL_TEST`) |
| `pnpm build && pnpm e2e` | End-to-end and accessibility tests (Playwright and axe) |

## Accounts (optional, local Postgres)

Accounts need Postgres 15 or newer. Without a database the app still runs, for guests only.

```bash
createuser -s shockwire && psql -c "alter user shockwire password 'shockwire'"
createdb -O shockwire shockwire && createdb -O shockwire shockwire_test
cp .env.example .env.local   # then set AUTH_SECRET
pnpm db:reset                # shim, migrations and seed
pnpm dev
```

Sign in at `/sign-in`. Until email is set up, the sign-in link appears on screen.
`pnpm db:migrate` applies new migrations, `pnpm db:seed` reloads the seed, and `pnpm db:seed:generate`
rebuilds `supabase/seed.sql` from the demo world.

See `docs/` for the design system, progress and decisions, and `.env.example` for optional configuration.

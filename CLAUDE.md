# SHOCKWIRE — working notes for Claude

@AGENTS.md

"See what the world does to the market." A mobile-first Next.js PWA that turns world events into a
feed of measured market reactions. The spec is BUILD_PROMPT.md (kept outside the repo); progress is in
docs/PROGRESS.md, decisions in docs/DECISIONS.md, and the visual system in docs/DESIGN.md.

## Commands

- `pnpm dev`: dev server on :3000
- `pnpm typecheck`, `pnpm lint`, `pnpm test` (Vitest), `pnpm e2e` (Playwright and axe; needs `pnpm build` first, serves on :3100)
- `pnpm build`: production build (Cache Components on, so every route is checked for instant navigation)
- `pnpm db:reset` (shim, migrations, seed; refuses supabase.co), `pnpm db:migrate`, `pnpm db:seed`, `pnpm db:seed:generate` (rebuild `supabase/seed.sql` from the mock world)
- `pnpm jobs <name|all|list>`: run scheduled jobs locally (ingest, movers, alerts, impacts, briefing, predictions, stats, backfill)
- `pnpm test:db`: RLS and search tests against `DATABASE_URL_TEST` (reset each run). `pnpm e2e` also uses the test DB.
- Local Postgres 16: `postgres://shockwire:shockwire@localhost:5432/shockwire` (and `shockwire_test`); secrets in `.env.local`, never committed.
- `node scripts/screenshots.mjs <outDir> <baseUrl> <routes...>`: 390×844 and 1440×900 screenshots. Env: `SCALE`, `REDUCED`, `STEP`, `WAIT`, `FULL`.

## Rules

- Every price, limit, threshold and ranking weight lives in `config/`. Never hard-code one in a component.
- Mock-first. `lib/providers/index.ts` picks providers; with no keys it serves the seeded mock world
  (`lib/providers/mock/`). Anything sample shows a "Demo data" badge, and sample events are never
  presented as real news. Publishers in sample data are fictional.
- TypeScript strict. Zod validates every route handler input. No secrets in client code. Server-only
  modules import `server-only`.
- Up/down colors only through `<Move>` (always ▲/▼ and a sign, never color alone) and `PriceFlash`.
- Text colors must pass AA on `glass` and `glass-raised`. `tests/unit/contrast.test.ts` keeps
  `config/theme.ts` and `app/globals.css` in sync.
- Motion: everything decorative switches off under `prefers-reduced-motion`, the in-app reduce-motion
  setting, or `prefers-contrast: more`.

## Accounts and data (Phase 2)

- Schema is Supabase-shaped: `supabase/migrations`, RLS on every table, `(select auth.uid())` in policies.
  Locally `db/local/supabase-shim.sql` provides roles, `auth.users` and `auth.uid()`. Add a new migration;
  never edit an applied one.
- Server code reaches the DB only through `lib/db` (`asUser(claims)`, `asAnon`, `asService`), so RLS applies.
  Use `asService` only for auth, jobs and validated Floor writes.
- Auth: `lib/auth` (session cookie, `AuthAdapter`). Account writes go through `POST /api/me` with one action
  from `lib/account/schema.ts`; add new actions there and in `lib/account/index.ts`.
- Client: components use `useUserState()` from `lib/client/account.tsx` (guest localStorage or the account),
  and call `requireAccount(kind, reason)` before account-worthy actions.

## The Floor (Phase 3)

- Writes: `POST /api/floor` with one action from `lib/floor/schema.ts`, handled in `lib/floor/write.ts`
  (service role after validation, rate limits and moderation). Reads: `lib/floor/read.ts` under RLS, with a
  mock fallback when there's no database (read-only Floor).
- Realtime: triggers `pg_notify('floor')` → `lib/realtime` → SSE at `/api/floor/stream` → clients refetch.
- AI: `lib/ai` (Anthropic SDK, structured outputs with Zod). No key means the rule-based review in
  `lib/ai/coach-input.ts`. Prompts are versioned in `lib/ai/prompts`. Moderation heuristics in
  `lib/moderation`. Thresholds live in `config/ai.ts` and `config/social.ts`.
- Dynamic routes without `generateStaticParams` (`/posts/[id]`, `/u/[handle]`) rely on the tab bar sitting in
  a `<Suspense>` in the root layout, because it reads the pathname.

## Money (Phase 4)

- Plans, prices, limits, trial, founding offer, referral reward: `config/plans.ts`. Ad rules: `config/ads.ts`.
- Paid checks on the server: `effective_plan(uid)` (SQL) via `planFor(session)` in `lib/billing`, then
  `can()`/`limit()` from `lib/billing/entitlements.ts`. Never trust the client's plan.
- All billing state changes go through `handleBillingEvent` (`lib/billing/events.ts`), from Stripe's webhook
  or the mock provider (`lib/billing/mock.ts`). Add new event types there and in `event-types.ts`.
- Stripe test mode: set `STRIPE_SECRET_KEY=sk_test_…`, run `pnpm stripe:setup`, then
  `stripe listen --forward-to localhost:3000/api/billing/webhook` and put its secret in `STRIPE_WEBHOOK_SECRET`.
- Client: `usePlan()`, `useCheckout()`, `usePortal()`, `useUpgrade().openUpgrade(reason)` from `lib/client/billing.tsx`.
- Ads: `lib/ads` (selection, caps, `placeFeedExtras`), `/api/ads*`, `components/ads/sponsored.tsx`.
  Affiliates: `lib/affiliates`, `/api/affiliate/*`, `components/affiliates/partner-links.tsx`.
  Feature flags (`ads`, `affiliates`, `referrals`): `lib/flags.ts`, rows in `feature_flags`.

## Data and intelligence (Phase 5)

- Providers: Massive (`MASSIVE_API_KEY`) and Marketaux (`MARKETAUX_API_KEY`), chosen in `lib/providers/index.ts`;
  demo world otherwise (`PROVIDERS=mock` forces it). Settings in `config/providers.ts`. The ticker universe is the
  `tickers` table: never save a symbol that isn't in it.
- Ingestion: `lib/ingest` (classify with AI or `rules.ts`, `validate.ts` guardrails, pure `cluster.ts`, DB `pipeline.ts`).
  Thresholds in `config/ingest.ts`. Prompts in `lib/ai/prompts` (classify, explain, briefing).
- Impacts: pure `lib/reactions/compute.ts` on daily bars with `lib/market/calendar.ts`; job in `lib/jobs/impacts.ts`.
  Never type reaction numbers; the backfill list is `config/backfill.ts`.
- Jobs: `lib/jobs` registry, `/api/jobs/[job]` (Bearer `CRON_SECRET`), `pnpm jobs <name|all|list>`. See docs/JOBS.md.
- Notifications: `notify()` in `lib/notifications` (in-app + push + email with dedupe keys); rules in `policy.ts`,
  event fan-out in `fanout.ts`. Award XP only through `awardOnce()` (the `xp_ledger`).

## Next.js 16.5 specifics (read node_modules/next/dist/docs before changing routing)

- `cacheComponents` and `partialPrefetching` are on. Data functions in `lib/data` use `"use cache"` and
  `cacheLife("minutes")`. `Date.now()` is only allowed inside a cache scope or after `await connection()`.
- Read `params` and `searchParams` inside a `<Suspense>` child, never at the top of a page (see
  `app/stocks/[ticker]/page.tsx`).
- Never export constants from a `"use client"` module for server use; shared values go in
  `lib/settings.ts` or `config/`.

## Layout map

- `app/`: routes (feed `/`, `/booming`, `/declining`, `/social`, `/profile`, `/hotspots`, `/database`, `/events/[slug]`, `/stories/[slug]`, `/stocks/[ticker]`, `/settings`, `/methodology`, `/sign-in`, `/onboarding`, `/auth/callback`, `/posts/[id]`, `/u/[handle]`, `/pricing`, `/billing/*`, `/r/[code]`, `/admin`, `/admin/moderation`, `/admin/ads`, `/admin/affiliates`), API (`/api/quotes`, `/api/search`, `/api/events/search`, `/api/auth/*`, `/api/me`, `/api/me/export`, `/api/me/delete`, `/api/floor`, `/api/floor/comments`, `/api/floor/stream`, `/api/admin/moderation`, `/api/admin/ads`, `/api/admin/affiliates`, `/api/billing/*`, `/api/alerts`, `/api/explain`, `/api/database/export`, `/api/ads*`, `/api/affiliate/*`, `/api/jobs/[job]`, `/api/notifications`, `/api/push`, `/api/briefing`); pages `/notifications`, `/briefing`
- `components/`: `admin`, `shell` (top bar, tape, tab bar, rails), `feed`, `movers`, `social`, `profile`, `stock`, `event`, `map`, `ui`, `account`, `onboarding`, `story`, `settings`, `billing`, `ads`, `affiliates`
- `lib/`: `billing`, `ads`, `affiliates`, `admin`, `alerts`, `flags.ts`, `viewer.ts`, `floor`, `ai`, `moderation`, `realtime`, `data` (cached server reads), `db`, `auth`, `account`, `search`, `email`, `rate-limit.ts`, `providers` (interfaces, plus `mock`), `feed` and `social` ranking, `impact.ts`, `client` (localStorage stores, quote polling), `utils`
- `config/`: ai, brand, theme, impact, feed, movers, plans, social, xp, notifications, auth, account, search, ads
- `supabase/`: migrations and generated seed; `db/local/`: local-only shim; `scripts/db/`: runner and seed generator; `scripts/stripe-setup.ts`
- `tests/`: `unit`, `db` (RLS, search), `e2e`

# Decisions

Short records of choices that aren't obvious from the code.

1. **Mock-first with a seeded world.** With no API keys, every provider is the deterministic mock in
   `lib/providers/mock`. Real tickers keep the product legible; prices, events and people are simulated, and
   every surface that shows them carries a "Demo data" badge. Sample publishers are fictional so nothing
   reads as a real outlet's reporting.
2. **Demo clock.** The mock world is a pure function of the minute (`demoNow`), so server renders,
   caches and tests agree. `/api/quotes` adds a 5-second tick on top for the live feel.
3. **Option P/L is an estimate.** Mock option trades use 8× leverage on the underlying, floored at −100%.
   They are labeled as estimates. Real option pricing comes with a real data provider.
4. **Measured beats predicted.** An event shows predicted severity until one full session has passed, then
   the measured level from `lib/impact.ts` (thresholds in `config/impact.ts`). Moves are market-adjusted
   (raw minus SPY).
5. **Ranking never rewards raw profit.** The Floor ranks by helpful feedback, lessons and engagement
   velocity with time decay. High scores need at least 5 closed trades and penalize losses.
6. **Cache Components snapshots.** Data reads are `"use cache"` with `cacheLife("minutes")`. Pages
   prerender and revalidate each minute. Live prices poll `/api/quotes` every 15 seconds through one shared
   query per screen.
7. **Database search: Postgres with an in-memory fallback.** `lib/search/events.ts` uses pg_trgm word
   similarity (threshold in `config/search.ts`, set per query) plus a websearch tsvector. With no
   `DATABASE_URL` it searches the mock world in memory with the same filters, so the app still runs keyless.
8. **Guest state in localStorage, imported on sign-in.** Watchlist, saves, votes and settings live in
   `sw:guest` and `sw:settings`. On first sign-in the client sends one `import` action, which merges
   (never overwrites) inside savepoints, then clears the guest store.
9. **Phase 2 database: plain Postgres, Supabase-compatible** (per the owner's direction). The schema will use
   a `public` schema with `auth.users`-shaped user ids (uuid), row-level-security policies written in the
   Supabase style, and auth behind an interface, so switching to a hosted Supabase project needs no rework.
10. **TypeScript pinned to ~6.0.** typescript-eslint doesn't support 6.1 yet.
11. **Charts: SVG now, Lightweight Charts later.** Hand-rolled SVG keeps Phase 1 light and accessible.
    Lightweight Charts arrives with real candles.
12. **Shared constants out of client modules.** Values exported from `"use client"` files reach the
    server as client references, so shared settings live in `lib/settings.ts`.
13. **Supabase shim for local Postgres.** `db/local/supabase-shim.sql` recreates the parts of Supabase the
    schema relies on: the `anon`, `authenticated` and `service_role` roles, `auth.users`, `auth.uid()`,
    `auth.jwt()` and `auth.role()` reading `request.jwt.claims`. Requests run as `set local role
    authenticated` with the claims set (`lib/db` `asUser`, `asAnon`, `asService`), so RLS behaves as on
    Supabase. On a hosted project, skip the shim and apply `supabase/migrations` as-is.
14. **Local magic-link auth behind an adapter.** `lib/auth/adapter.ts` stores hashed one-time tokens in
    `auth.magic_links` and signs an HS256 session JWT with Supabase-shaped claims. Switching to Supabase
    means a second `AuthAdapter` built on `@supabase/ssr`; routes and RLS don't change.
15. **Private profile data in its own table.** `profiles` is public (handle, avatar, plan); interests,
    regions, the 18+ confirmation and onboarding time live in `profile_private`, readable only by the owner.
    Owners can update only handle, display name, bio and avatar (column grants), never plan or role.
16. **Prompt once, then let guests continue.** Each guest action kind prompts for an account once per
    session; skipping keeps the action locally with a short toast.
17. **Free-plan archive window.** Free accounts and guests search the last 30 days plus "Greatest hits"
    (impact 4 and up, `config/plans.ts`). Locked results are counted and shown as an upsell.
18. **In-memory rate limiting for now.** Fixed windows per IP and email (`config/auth.ts`). Moves to a shared
    store when the app runs on more than one instance.
19. **Stats are written by jobs.** `user_stats` is readable by everyone and writable only by the service role;
    Phase 4 jobs recompute XP, streaks and accuracy so clients can't award themselves points.
20. **E2E flag.** `E2E=1` lets a production build return dev magic links, use a non-secure cookie on
    localhost and run without `AUTH_SECRET` (Playwright passes a test secret). Never set it in a deployment.
21. **Floor writes go through the server.** Users can't insert or update posts, comments, poll options or
    AI reviews directly (grants revoked). `POST /api/floor` validates with Zod, rate-limits, prices the
    trade, runs moderation and then writes with the service role. RLS still governs every read: held and
    blocked content is visible only to its author. Counters (comments, reactions, votes) are kept by triggers.
22. **Realtime through LISTEN/NOTIFY and SSE.** Comment and reaction triggers call `pg_notify('floor', …)`;
    one listener per server instance (`lib/realtime`) fans out to `GET /api/floor/stream`, which sends ids
    only. Clients refetch through `/api/floor/comments`, so RLS decides what each viewer sees. On hosted
    Supabase this can move to Supabase Realtime without changing the UI.
23. **P/L is computed, never typed.** Prices are checked against that day's candle; a price outside the
    high-low range (with a small tolerance) posts with a flag rather than being refused. Options are
    estimated from the underlying with a fixed leverage (`config/social.ts`). Open trades mark to the live quote.
24. **Moderation: heuristics first, then AI, stricter wins.** `lib/moderation/heuristics.ts` scores promo
    language on small caps, signal selling, referral codes, contact details, links from new accounts and
    repeated text. A heuristic block is final. With an Anthropic key, the fast model classifies too. Three
    open reports hold an item for review. Every automatic and manual decision is logged in
    `moderation_actions`; admins (`profiles.role = 'admin'`) work the queue at `/admin/moderation`.
25. **Canned AI with no key.** The AI Coach only calls Anthropic when `ANTHROPIC_API_KEY` is set. Without it,
    a rule-based review with the same schema is stored and labeled "Rule-based review". Model ids come from
    `AI_MODEL_FAST` and `AI_MODEL_SMART`. A failed or invalid AI answer retries once, then falls back to the
    rule-based review. Reviews count against the plan's monthly allowance and are private until published.
26. **Leaderboards from closed trades.** Scores are computed on read from published closed trades in the
    window (average return minus half the largest loss, minimum 5 trades), not stored, so they can't drift.
27. **Screenshot uploads deferred.** Trade tickets are text and prices only for now; image upload needs
    storage and image moderation, which arrive with hosted Supabase.
28. **Mock billing through the real handler.** Without `STRIPE_SECRET_KEY`, and only outside production (or
    with `E2E` or `BILLING_MOCK=1`), checkout and the portal are test-mode pages on this site. They build
    Stripe-shaped events and pass them to the same `handleBillingEvent` the webhook uses, so the mock tests
    the code that runs in production. The checkout token is HMAC-signed with `AUTH_SECRET`.
29. **`effective_plan()` is the source of truth.** A security-definer SQL function picks the best live
    subscription (active, trialing, or past due within grace) and falls back to `profiles.plan` for
    accounts that never subscribed (comped and sample accounts). `profiles.plan` is a cache refreshed by
    the webhook handler for display. Every server-side paid check calls the function.
30. **Idempotent, ordered webhooks.** The event id goes into `webhook_events` (`on conflict do nothing`) in
    the same transaction as the changes: a replay is a no-op, and a failure rolls back both so Stripe's retry
    runs cleanly. Subscription rows keep `last_event_at` and ignore older events.
31. **Founding seats are sticky.** A founding member who changes plan loses the founding price for good,
    but their seat still counts, so the 500 can't be re-sold. Prices are matched by lookup key, stored on
    the subscription, because real price ids don't contain it.
32. **Grace, not instant downgrade.** A failed payment keeps the plan for `billing.graceDays` (3) while
    Stripe retries, with an email. When retries run out Stripe cancels, and the plan drops to Free.
33. **Referral credit on the first paid invoice.** Not at sign-up, so trials can't be farmed. The reward is a
    `billing_credits` row and, with Stripe, a customer balance credit with an idempotency key.
34. **Our own ad server, brand-safe by rule.** Campaigns live in Postgres; the server decides who sees ads
    (never paid plans), applies per-viewer daily caps on a salted viewer hash, and never places an ad next
    to conflict or impact 4+ events. No third-party ad scripts, so no cross-site tracking.
35. **Affiliates off by default.** Links show only for partners an admin enables, always with the
    disclosure, and the click route only redirects to the stored partner URL.
36. **Massive and Marketaux.** Chosen for market data and news. Both adapters turn on per key; the universe is
    our own `tickers` table, so neither can introduce an unknown symbol. Massive auth uses the
    `Authorization: Bearer` header so the key never appears in URLs or logs.
37. **Sessions come from bars.** A day is a trading session if the provider has a daily bar for it; only early
    closes are listed in config. This handles holidays and unscheduled closures without a calendar feed.
38. **Impacts store their inputs.** Each reaction row keeps base and end dates and prices and the benchmark
    return, so a reader (or the done-when spot check) can recompute it by hand.
39. **Rules first, AI when keyed.** Classification, the briefing intro and "Why it's moving" all have a
    rule-based path with the same output shape. The AI path validates with Zod, retries once and falls back.
40. **Headlines only.** We store the headline, link and publisher; the provider's snippet is used for
    classification in memory and never stored or shown.
41. **Demo stays demo.** On mock providers only sample events are measured and resolved; on real providers only
    real events are. The sample wire's events are flagged `is_sample` and badged.
42. **XP through a ledger.** Every award is a `xp_ledger` row keyed by (user, reason, ref), so jobs can re-run
    safely. Streak days live in `activity_days` in the user's local date.

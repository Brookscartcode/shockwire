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
7. **Database search is client-side in Phase 1.** The archive is small, so filtering runs in the browser.
   It moves to Postgres full-text search in Phase 2.
8. **Guest state in localStorage until Phase 2.** Watchlist, saves, votes and settings live in
   `sw:guest` and `sw:settings`. Sign-up migrates them.
9. **Phase 2 database: plain Postgres, Supabase-compatible** (per the owner's direction). The schema will use
   a `public` schema with `auth.users`-shaped user ids (uuid), row-level-security policies written in the
   Supabase style, and auth behind an interface, so switching to a hosted Supabase project needs no rework.
10. **TypeScript pinned to ~6.0.** typescript-eslint doesn't support 6.1 yet.
11. **Charts: SVG now, Lightweight Charts later.** Hand-rolled SVG keeps Phase 1 light and accessible.
    Lightweight Charts arrives with real candles.
12. **Shared constants out of client modules.** Values exported from `"use client"` files reach the
    server as client references, so shared settings live in `lib/settings.ts`.

# Progress

## Phase 1: shell, design system, mock world, core screens (done)

- Design system: tokens and type scale in `app/globals.css` and `config/theme.ts`, pixel icon set,
  screen effects (off/subtle/full), colorblind pair, reduced motion. See docs/DESIGN.md.
- Seeded mock world: about 180 real tickers with simulated prices, 43 sample events (33 live, 10 archive),
  12 hotspots, 8 stories, 12 users, 32 posts and 5 playbooks. It is deterministic per minute, with 5-second live ticks.
- Screens: impact feed (card zero, transmission reveal, impact meter, reaction chart, prediction,
  interstitials, caught-up card, J/K and arrow keys), hotspots radar, event database, Booming and Declining
  (terminal rows, attribution, momentum, quality filter, timeframes and views), the Floor (trade tickets,
  high scores, filters), guest profile (player card, watchlist), event detail, stock detail, settings
  and methodology.
- Desktop: three columns with watchlist rail, main column and live movers/stories rail; floating dock.
- Tests: 41 unit tests (mock world, impact levels, feed ranking and layout, the Floor, color contrast)
  and 28 e2e tests (shell, tab navigation, J/K, reduced motion, and axe on 10 routes in two viewports).
- Lighthouse accessibility: 100 on /, /booming and /social; 99 on /profile.

### Known issues

- A React text-hydration warning (#418) appeared once on desktop in production and did not reproduce
  in about 50 further loads. Likely cause: a one-minute cache entry revalidating between the prerendered
  shell and the streamed payload, so a price differs by one tick. React recovers by client rendering.
  Revisit when real providers land.
- Charts are hand-rolled SVG. Lightweight Charts is installed for Phase 2.
- Checkout, alerts, posting and sign-up are UI only and say so in a toast.

## Phase 2: accounts and persistence (done)

Plain Postgres locally, with a Supabase-compatible schema and auth (see DECISIONS 9 and 13 to 20).

- Schema: migrations in `supabase/migrations` (market tables, then accounts), RLS on every table, and a
  generated seed (`supabase/seed.sql`, built from the mock world by `pnpm db:seed:generate`).
- Auth: email magic links and a 30-day session cookie. With no email provider, the sign-in screen shows the
  link on screen (development only). New accounts get a profile, stats, a default watchlist and
  notification prefs from a database trigger.
- Guests browse everything. Saving, following, voting and editing the watchlist work as a guest. The first
  time per session each prompts for an account, and guest state is imported on first sign-in.
- Onboarding: handle and 18+ confirmation, interests and regions, a 3 to 5 ticker watchlist, alerts. The feed
  is then shaped by the watchlist.
- Profiles, watchlists, saved events, story follows, prediction and sentiment votes, and notification prefs
  persist per account. Settings has sign out, "Download my data" (JSON) and account deletion.
- Database search runs in Postgres (trigram plus full-text), with filters in the URL, paging and the
  free-plan window (30 days plus Greatest hits). About 10 to 30 ms on seed data; the budget is 300 ms.
- Story pages (`/stories/[slug]`) with timeline, assets to watch and follow. Stock charts mark events.
- Tests: 48 unit, 20 database (13 RLS, 7 search including the latency budget) and 72 e2e, including
  sign-up, onboarding, a watchlist-shaped feed and guest import.

### Known issues

- Email delivery is not wired: magic links are shown on screen in development and in E2E. Resend lands in
  Phase 5. In production without email, sign-in says accounts are unavailable.
- Google and Apple sign-in wait for a hosted Supabase project.
- The rate limiter is in memory, per server instance.
- Stats (XP, streak, prediction accuracy) are stored but only recomputed by jobs from Phase 4.

## Phase 3: the Floor, coach and social (done)

- Composer: trade tickets (shares or options, open or closed, size %, emotion, thesis), ideas, lessons and
  polls. P/L is computed from prices and checked against the day's range.
- Post pages (`/posts/[id]`) with the full ticket, the AI Coach debrief and a live comment thread: replies
  two levels deep, structured feedback ("did well" and "could do better") on other people's trades, and
  "Mark helpful" for the author. Reactions and poll votes persist per account.
- Public profiles (`/u/[handle]`) with the player card, follow and posts. The Following feed uses real follows.
- AI Coach: schema-validated debriefs (verdict, what went right, what to improve, risk check, what the news
  did, tags). Rule-based when there's no Anthropic key. Counted against the plan's monthly reviews;
  private until the author publishes it.
- Moderation: heuristics plus optional AI on every post and comment, reports with reasons, auto-hold at
  three reports, and an admin queue with a log (`/admin/moderation`).
- Leaderboards: weekly and monthly, from self-reported closed trades; "Best lesson this week" on the Floor.
- Tests: 62 unit, 27 database (7 new for the Floor's RLS) and 85 e2e, including two browsers seeing a
  comment arrive live, posting a trade and getting a debrief, and a pump-and-dump post being blocked.

### Known issues

- Make a user an admin with `update public.profiles set role = 'admin' where handle = '…';`. There's no
  admin UI for roles yet, and the queue isn't linked from the app.
- Screenshot uploads on trade tickets are deferred (DECISIONS 27).
- XP awarded for posting and helpful feedback is written by the server, but the level-up animation and
  badges come in Phase 4.
- Realtime is one listener per server instance; fine for one instance.

## Phase 4: money (done)

- Plans and prices in `config/plans.ts`: Free, Pro ($12.99/mo or $99/yr) and Elite ($29.99/mo or $249/yr),
  a 7-day trial on first annual subscriptions, and the founding-member offer ($69/yr Pro for the first 500
  annual members, kept while they stay on that price).
- `/pricing` with plan cards and the full comparison table; the upgrade sheet opens from every paywall
  (archive, explainers, AI reviews, price and event alerts, CSV export, movers rows).
- Checkout, customer portal and webhooks. With Stripe keys: Stripe Checkout and the Billing Portal, and
  `/api/billing/webhook` verifies signatures. Without keys (development, E2E): a test-mode checkout and
  portal on this site that emit Stripe-shaped events through the same handler, with test tools for
  failed payments, retries running out and ending a trial.
- `pnpm stripe:setup` creates the products, prices (by lookup key), portal settings and, with
  `--webhook URL`, the webhook endpoint. It refuses live keys unless `--live` is passed.
- Entitlements on the server: every paid check uses `public.effective_plan()`. Webhook events are recorded
  in the same transaction as their effects, so replays do nothing; older events never overwrite newer ones.
  A failed payment keeps the plan for a 3-day grace period, with an email.
- Usage counters: free explainers per day (distinct symbols), AI reviews per month, price and event alerts.
  CSV export of database searches for Pro.
- Stock pages: "Set alert" (price or news event) and "Post trade" open real sheets; "Why it's moving"
  counts against the free allowance.
- Referrals: `/r/<code>` sets a cookie; a referred friend gets a 30-day trial, and the referrer gets a month
  of Pro credit on the friend's first paid invoice. Settings shows the link and counts.
- Internal ad server for the free plan and guests: sponsored cards in the feed (first after 6 cards, then at
  most one per 10, never next to a conflict card or an impact 4+ event, contextual by category) and a row
  below rank 5 on the movers lists. Frequency caps per viewer per day, impressions at 50% visible, clicks
  through a counting redirect. Pro upsell cards for free users. Admin at `/admin/ads`.
- Affiliate links ("Trade NVDA" on stock pages, "Don't have a broker yet?" in onboarding) with the
  disclosure beside them. Off until a partner is enabled at `/admin/affiliates`; the sample partners are off.
- Deleting an account cancels its Stripe subscriptions first.
- Tests: 69 unit, 38 database (11 new: lifecycle, replays, out-of-order events, grace, referrals, usage,
  RLS on billing tables) and 93 e2e, including upgrading to Pro through checkout and a guest hitting a paywall.

### Known issues

- Verified against the mock provider only. Real Stripe test mode needs `sk_test` keys; the steps are in
  CLAUDE.md under "Money".
- Price alerts are stored and counted, but notifications are sent in Phase 5.
- Ad and affiliate stats are raw counts; no reporting exports yet.

## Phase 5: real data and intelligence (in progress)

### Part 1: the pipeline, running on demo data (this change)

Providers are chosen: Massive for market data and Marketaux for news. Everything below runs on the seeded
demo world with no keys, and switches to the real providers when `MASSIVE_API_KEY` and `MARKETAUX_API_KEY`
are set.

- Providers: `lib/providers/massive` (snapshot quotes, daily bars with cached 52-week range, SMAs and
  performance, intraday bars, movers over our own ticker universe, market status) and
  `lib/providers/marketaux` (articles with entity tags and match scores). `getDailyBars` and
  `hasRealHistory` added to `MarketDataProvider`. `PROVIDERS=mock` forces the demo world.
- Sample wire (`lib/providers/mock/wire.ts`): fictional headlines from fictional publishers, a new scenario
  every 40 minutes, so ingestion, clustering and notifications run end to end with no keys.
- Ingestion (`lib/ingest`): fetch since a cursor, store headlines and links only, classify with the fast
  model in batches (structured output, Zod, one retry) or by rules, drop any ticker not in `tickers`,
  cluster into events (same cluster key, or same category plus shared tickers plus similar headline, within
  36 hours) and stories (same category and region, 2+ shared tickers), mark "Confirmed" at two tier 1–2
  sources, then notify.
- Impacts (`lib/reactions/compute.ts`, `lib/market/calendar.ts`): baseline is the last regular-session close
  before the event, windows close at the first session after it and +1, +5, +20 sessions, market-adjusted
  against SPY, plus a 120-day pre-event beta. Days without a bar aren't sessions, so holidays and
  closures need no list. `event_impacts` now stores base and end dates and prices, so every number can be
  checked by hand. Hand-checked unit tests cover weekends, after-close and intraday events, September 2001
  and daylight saving.
- Historical backfill (`config/backfill.ts`, 16 events): computed from provider bars only, skipped on demo
  data. Massive's history starts around 2003, so the 1990 event is reported as needing another index source.
- Jobs (`lib/jobs`, `/api/jobs/<name>` with `CRON_SECRET`, `pnpm jobs <name|all|list>`): ingest, movers
  snapshots, price alerts, impacts, Daily Briefing, prediction resolution, stats (vote XP, accuracy,
  streaks with plan freezes, levels, leaderboard snapshots) and backfill. Logged in `job_runs`; one running
  copy per job; failures can email `ADMIN_ALERT_EMAIL`. Schedules in `config/jobs.ts` and docs/JOBS.md.
- Notifications (`lib/notifications`): in-app rows with dedupe keys and RLS; Web Push with VAPID
  (`web-push`), the daily cap and quiet hours in the user's time zone; email through Resend's API for the
  briefing, billing and magic links. Fan-out for event alerts, watchlist matches, impact 4+ and followed
  stories. `/notifications` with a push opt-in, and a push-only service worker (`public/sw.js`).
- Daily Briefing: built once a day (three events, three movers, one lesson, AI intro or a rule-based one),
  delivered at each user's local time; `/briefing` awards XP once a day and counts toward the streak.
- "Why it's moving": with a key, the smart model explains the move from the ticker's tagged headlines in the
  last 48 hours, cites only article ids it was given, and says plainly when nothing explains it. Cached 15
  minutes per ticker. Without a key, the rule-based line as before.
- Tests: 101 unit (32 new) and 46 database (8 new: ingestion end to end, no unknown tickers saved,
  idempotent reruns, notification and push RLS, price alerts, briefing, every job).

### Still to do in Phase 5

- Feed, event, story, stock and movers pages still read the demo world. Next: read ingested events, measured
  impacts and movers snapshots from Postgres when real providers are on, with catalysts from our own events.
- Verify both adapters against live keys (written from the docs; not yet called for real), then the
  done-when checks: real events within 10 minutes, three hand-checked impacts, no unknown tickers.
- Confirm Massive's and Marketaux's terms allow public display on a commercial site; show delay labels.
- The 1990 backfill needs a one-time S&P index source.

-- Phase 5: real data and intelligence.
-- News ingestion, clustering metadata, measured impacts with their inputs, movers snapshots,
-- prediction resolution, XP ledger and streak days, notifications, push subscriptions,
-- the Daily Briefing and cached "Why it's moving" explainers.

------------------------------------------------------------------------------
-- Ingestion
------------------------------------------------------------------------------

-- Headlines and links only (BUILD_PROMPT 12): never article text. The provider's snippet is used for
-- classification in memory and is not stored.
create table public.news_articles (
  id text primary key,
  provider text not null,
  provider_article_id text not null,
  source_id text not null references public.sources (id),
  url text,
  title text not null,
  published_at timestamptz not null,
  provider_tickers text[] not null default '{}',
  fetched_at timestamptz not null default now(),
  classified_at timestamptz,
  market_relevant boolean,
  classification jsonb,
  model text,
  prompt_version text,
  event_id text references public.events (id) on delete set null,
  is_sample boolean not null default false,
  unique (provider, provider_article_id)
);
create index news_articles_published_idx on public.news_articles (published_at desc);
create index news_articles_unclassified_idx on public.news_articles (fetched_at) where classified_at is null;
create index news_articles_event_idx on public.news_articles (event_id);
create index news_articles_tickers_idx on public.news_articles using gin (provider_tickers);

-- Where each provider's feed was last read up to.
create table public.ingest_cursors (
  provider text primary key,
  last_published_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.events
  add column origin text not null default 'sample' check (origin in ('sample', 'ingested', 'historical', 'editorial')),
  add column cluster_key text,
  add column tickers_key text[] not null default '{}',
  add column model text,
  add column prompt_version text,
  add column impact_computed_at timestamptz,
  add column measured_note text;
create index events_cluster_idx on public.events (cluster_key, occurred_at desc);
create index events_origin_idx on public.events (origin, occurred_at desc);

alter table public.stories
  add column origin text not null default 'sample' check (origin in ('sample', 'ingested', 'editorial')),
  add column category text,
  add column region text;

-- Everything a reader needs to check a measured reaction by hand.
alter table public.event_impacts
  add column base_date date,
  add column base_price numeric,
  add column end_date date,
  add column end_price numeric,
  add column benchmark_return numeric,
  add column beta numeric,
  add column beta_adjusted_return numeric,
  add column provider text;

-- One running copy of each job at a time (the runner marks stale runs failed first).
create unique index job_runs_one_running on public.job_runs (job) where status = 'running';

------------------------------------------------------------------------------
-- Movers snapshots
------------------------------------------------------------------------------

create table public.movers_snapshots (
  id bigint generated always as identity primary key,
  taken_at timestamptz not null default now(),
  direction text not null check (direction in ('up', 'down')),
  timeframe text not null,
  view text not null,
  provider text not null,
  rows jsonb not null
);
create index movers_snapshots_idx on public.movers_snapshots (direction, timeframe, view, taken_at desc);

------------------------------------------------------------------------------
-- Predictions: what a question resolves against
------------------------------------------------------------------------------

alter table public.predictions
  add column ref_date date,
  add column ref_price numeric,
  add column resolve_price numeric;
create index predictions_open_idx on public.predictions (resolves_at) where outcome is null;

------------------------------------------------------------------------------
-- XP ledger and activity days (streaks)
------------------------------------------------------------------------------

-- One row per award, so jobs can re-run without paying twice.
create table public.xp_ledger (
  user_id uuid not null references public.profiles (id) on delete cascade,
  reason text not null,
  ref text not null,
  xp integer not null,
  created_at timestamptz not null default now(),
  primary key (user_id, reason, ref)
);

-- A day counts toward a streak when the user reads the briefing or votes on a prediction (BUILD_PROMPT 8).
-- `day` is the user's local date.
create table public.activity_days (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  kinds text[] not null default '{}',
  primary key (user_id, day)
);

alter table public.user_stats
  add column best_streak integer not null default 0,
  add column freezes_used_month text,
  add column freezes_used integer not null default 0;

create table public.leaderboard_snapshots (
  period text not null check (period in ('weekly', 'monthly')),
  period_start date not null,
  rows jsonb not null,
  computed_at timestamptz not null default now(),
  primary key (period, period_start)
);

------------------------------------------------------------------------------
-- Notifications
------------------------------------------------------------------------------

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('high_impact', 'watchlist_event', 'story_update', 'price_alert', 'event_alert', 'briefing', 'reply', 'ai_review', 'billing')),
  title text not null check (char_length(title) <= 140),
  body text not null default '' check (char_length(body) <= 500),
  url text check (url ~ '^/'),
  dedupe_key text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  push_sent_at timestamptz,
  email_sent_at timestamptz,
  unique (user_id, dedupe_key)
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://'),
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  last_ok_at timestamptz
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.notification_prefs
  add column push_enabled boolean not null default true,
  add column email_briefing boolean not null default true,
  add column price_alerts boolean not null default true;

alter table public.alerts
  add column last_triggered_at timestamptz;

------------------------------------------------------------------------------
-- Daily Briefing and explainers
------------------------------------------------------------------------------

create table public.briefings (
  day date primary key,
  payload jsonb not null,
  model text not null,
  prompt_version text not null,
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.explainers (
  symbol text not null references public.tickers (symbol) on delete cascade,
  bucket timestamptz not null,
  payload jsonb not null,
  model text not null,
  prompt_version text not null,
  created_at timestamptz not null default now(),
  primary key (symbol, bucket)
);

------------------------------------------------------------------------------
-- Row Level Security
------------------------------------------------------------------------------

alter table public.news_articles enable row level security;
alter table public.ingest_cursors enable row level security;
alter table public.movers_snapshots enable row level security;
alter table public.xp_ledger enable row level security;
alter table public.activity_days enable row level security;
alter table public.leaderboard_snapshots enable row level security;
alter table public.notifications enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.briefings enable row level security;
alter table public.explainers enable row level security;

-- Headlines and links are public, like event_articles. The raw classification stays server-side.
create policy "Article headlines are public" on public.news_articles for select to anon, authenticated using (true);
revoke select on public.news_articles from anon, authenticated;
grant select (id, source_id, url, title, published_at, event_id, is_sample) on public.news_articles to anon, authenticated;

create policy "Movers snapshots are public" on public.movers_snapshots for select to anon, authenticated using (true);
create policy "Leaderboards are public" on public.leaderboard_snapshots for select to anon, authenticated using (true);
create policy "Briefings are public" on public.briefings for select to anon, authenticated using (true);

create policy "Owners read their XP" on public.xp_ledger for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Owners read their activity" on public.activity_days for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Owners read their notifications" on public.notifications for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Owners mark notifications read" on public.notifications for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke update on public.notifications from anon, authenticated;
grant update (read_at) on public.notifications to authenticated;

create policy "Owners read their push subscriptions" on public.push_subscriptions for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Owners add push subscriptions" on public.push_subscriptions for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Owners remove push subscriptions" on public.push_subscriptions for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ingest_cursors and explainers: service role only (no client policies).

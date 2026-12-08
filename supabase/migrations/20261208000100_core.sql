-- SHOCKWIRE core schema: reference data, events and stories.
-- Runs unchanged on Supabase and on local Postgres with db/local/supabase-shim.sql.

create extension if not exists pg_trgm with schema extensions;

-- Keeps updated_at honest on every table that has one.
create or replace function public.touch_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end
$$;

------------------------------------------------------------------------------
-- Reference data
------------------------------------------------------------------------------

create table public.tickers (
  symbol text primary key check (symbol ~ '^[A-Z][A-Z0-9.\-]{0,9}$'),
  name text not null,
  exchange text not null,
  sector text not null,
  industry text not null,
  kind text not null check (kind in ('stock', 'etf', 'index', 'commodity')),
  market_cap numeric,
  logo_url text,
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);
create index tickers_name_trgm on public.tickers using gin (name extensions.gin_trgm_ops);
create index tickers_symbol_trgm on public.tickers using gin (symbol extensions.gin_trgm_ops);
create trigger tickers_touch before update on public.tickers for each row execute function public.touch_updated_at();

-- Editable sector-to-ETF map used for sector reactions.
create table public.sector_etfs (
  sector text primary key,
  etf_symbol text not null references public.tickers (symbol)
);

create table public.sources (
  id text primary key,
  name text not null,
  domain text unique,
  -- 1 = top tier wire or paper of record, 3 = unknown. "Confirmed" needs two independent tier 1–2 sources.
  reputation_tier smallint not null default 3 check (reputation_tier between 1 and 3),
  is_fictional boolean not null default false
);

create table public.hotspots (
  id text primary key,
  name text not null,
  lat double precision not null,
  lng double precision not null,
  exposure text[] not null default '{}'
);

create table public.stories (
  id text primary key,
  slug text not null unique,
  title text not null,
  summary text not null,
  hotspot_id text references public.hotspots (id),
  assets_to_watch text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger stories_touch before update on public.stories for each row execute function public.touch_updated_at();

------------------------------------------------------------------------------
-- Events
------------------------------------------------------------------------------

create table public.events (
  id text primary key default gen_random_uuid()::text,
  slug text not null unique,
  title text not null,
  summary text not null,
  why_it_matters text not null,
  category text not null,
  event_type text not null,
  region text not null,
  countries text[] not null default '{}',
  lat double precision,
  lng double precision,
  severity_predicted smallint not null check (severity_predicted between 1 and 5),
  severity_measured smallint check (severity_measured between 1 and 5),
  -- Editorial status. "Breaking" is derived at read time from recency and impact.
  status text not null default 'developing' check (status in ('developing', 'confirmed')),
  occurred_at timestamptz not null,
  story_id text references public.stories (id) on delete set null,
  hotspot_id text references public.hotspots (id) on delete set null,
  analog_id text references public.events (id) on delete set null,
  human_impact_note text,
  is_sample boolean not null default false,
  search tsvector generated always as (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(summary, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(why_it_matters, '') || ' ' || coalesce(event_type, '')), 'C')
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index events_occurred_idx on public.events (occurred_at desc);
create index events_category_idx on public.events (category, occurred_at desc);
create index events_region_idx on public.events (region, occurred_at desc);
create index events_story_idx on public.events (story_id);
create index events_search_idx on public.events using gin (search);
create index events_title_trgm on public.events using gin (title extensions.gin_trgm_ops);
create index events_countries_idx on public.events using gin (countries);
create trigger events_touch before update on public.events for each row execute function public.touch_updated_at();

-- Headlines and links only: never full article text.
create table public.event_articles (
  event_id text not null references public.events (id) on delete cascade,
  source_id text not null references public.sources (id),
  title text not null,
  url text,
  published_at timestamptz,
  primary key (event_id, source_id)
);

create table public.event_tickers (
  event_id text not null references public.events (id) on delete cascade,
  symbol text not null references public.tickers (symbol),
  relation text not null check (relation in ('direct', 'sector', 'supplier', 'competitor', 'commodity_proxy')),
  confidence numeric not null default 1 check (confidence between 0 and 1),
  -- First-session raw move, %, while impacts are still maturing.
  first_move_pct numeric,
  primary key (event_id, symbol)
);
create index event_tickers_symbol_idx on public.event_tickers (symbol);

create table public.event_impacts (
  event_id text not null references public.events (id) on delete cascade,
  symbol text not null references public.tickers (symbol),
  "window" text not null check ("window" in ('first', 'd1', 'd5', 'd20')),
  raw_return numeric not null,
  adjusted_return numeric not null,
  computed_at timestamptz not null default now(),
  primary key (event_id, symbol, "window")
);

create table public.predictions (
  id text primary key default gen_random_uuid()::text,
  event_id text not null references public.events (id) on delete cascade,
  symbol text not null references public.tickers (symbol),
  question text not null,
  resolves_at timestamptz not null,
  outcome text check (outcome in ('yes', 'no')),
  resolved_at timestamptz
);
create index predictions_event_idx on public.predictions (event_id);

create table public.playbooks (
  slug text primary key,
  title text not null,
  bullets text[] not null,
  caveat text not null,
  status text not null default 'draft' check (status in ('draft', 'published')),
  approved_by uuid references auth.users (id) on delete set null,
  published_at timestamptz,
  updated_at timestamptz not null default now()
);
create trigger playbooks_touch before update on public.playbooks for each row execute function public.touch_updated_at();

------------------------------------------------------------------------------
-- Operations
------------------------------------------------------------------------------

create table public.job_runs (
  id bigint generated always as identity primary key,
  job text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running' check (status in ('running', 'ok', 'failed')),
  details jsonb not null default '{}'::jsonb
);
create index job_runs_job_idx on public.job_runs (job, started_at desc);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null,
  target_type text,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.feature_flags (
  key text primary key,
  enabled boolean not null default false,
  rollout_pct smallint not null default 100 check (rollout_pct between 0 and 100),
  description text not null default ''
);

------------------------------------------------------------------------------
-- Row Level Security: public reference data is readable by everyone, writable only by
-- the service role (which bypasses RLS). Operations tables have no client policies at all.
------------------------------------------------------------------------------

alter table public.tickers enable row level security;
alter table public.sector_etfs enable row level security;
alter table public.sources enable row level security;
alter table public.hotspots enable row level security;
alter table public.stories enable row level security;
alter table public.events enable row level security;
alter table public.event_articles enable row level security;
alter table public.event_tickers enable row level security;
alter table public.event_impacts enable row level security;
alter table public.predictions enable row level security;
alter table public.playbooks enable row level security;
alter table public.job_runs enable row level security;
alter table public.audit_log enable row level security;
alter table public.feature_flags enable row level security;

create policy "Tickers are public" on public.tickers for select to anon, authenticated using (true);
create policy "Sector map is public" on public.sector_etfs for select to anon, authenticated using (true);
create policy "Sources are public" on public.sources for select to anon, authenticated using (true);
create policy "Hotspots are public" on public.hotspots for select to anon, authenticated using (true);
create policy "Stories are public" on public.stories for select to anon, authenticated using (true);
create policy "Events are public" on public.events for select to anon, authenticated using (true);
create policy "Event articles are public" on public.event_articles for select to anon, authenticated using (true);
create policy "Event tickers are public" on public.event_tickers for select to anon, authenticated using (true);
create policy "Event impacts are public" on public.event_impacts for select to anon, authenticated using (true);
create policy "Predictions are public" on public.predictions for select to anon, authenticated using (true);
create policy "Published playbooks are public" on public.playbooks for select to anon, authenticated using (status = 'published');
create policy "Flags are readable" on public.feature_flags for select to anon, authenticated using (true);

-- SHOCKWIRE accounts: profiles, watchlists, saves, follows, votes and preferences.
-- Every table has RLS. Users read and write only their own rows, except where a row is public by design.

------------------------------------------------------------------------------
-- Profiles: public card plus a private settings row
------------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  handle text unique check (handle ~ '^[a-z0-9_]{3,20}$'),
  display_name text check (char_length(display_name) <= 40),
  bio text check (char_length(bio) <= 160),
  avatar_seed integer not null default 0,
  plan text not null default 'free' check (plan in ('free', 'pro', 'elite')),
  role text not null default 'user' check (role in ('user', 'editor', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();

-- Private to the owner: onboarding answers and the 18+ confirmation.
create table public.profile_private (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  interests text[] not null default '{}',
  regions text[] not null default '{}',
  adult_confirmed_at timestamptz,
  onboarded_at timestamptz,
  last_visit_at timestamptz,
  updated_at timestamptz not null default now()
);
create trigger profile_private_touch before update on public.profile_private for each row execute function public.touch_updated_at();

create table public.user_stats (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  xp integer not null default 0,
  level integer not null default 1,
  streak integer not null default 0,
  last_streak_day date,
  predictions_made integer not null default 0,
  predictions_correct integer not null default 0,
  updated_at timestamptz not null default now()
);

create table public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  followee_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index follows_followee_idx on public.follows (followee_id);

------------------------------------------------------------------------------
-- Watchlists and holdings
------------------------------------------------------------------------------

create table public.watchlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null default 'Watchlist' check (char_length(name) between 1 and 40),
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index watchlists_one_default on public.watchlists (user_id) where is_default;

create table public.watchlist_items (
  watchlist_id uuid not null references public.watchlists (id) on delete cascade,
  symbol text not null references public.tickers (symbol),
  position integer not null default 0,
  added_at timestamptz not null default now(),
  primary key (watchlist_id, symbol)
);
create index watchlist_items_symbol_idx on public.watchlist_items (symbol);

create table public.holdings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  symbol text not null references public.tickers (symbol),
  -- Dollar amounts are optional by design.
  quantity numeric check (quantity is null or quantity >= 0),
  cost_basis numeric check (cost_basis is null or cost_basis >= 0),
  created_at timestamptz not null default now(),
  unique (user_id, symbol)
);

------------------------------------------------------------------------------
-- Saves, follows, votes and reactions
------------------------------------------------------------------------------

create table public.saved_events (
  user_id uuid not null references public.profiles (id) on delete cascade,
  event_id text not null references public.events (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, event_id)
);

create table public.story_follows (
  user_id uuid not null references public.profiles (id) on delete cascade,
  story_id text not null references public.stories (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, story_id)
);

create table public.prediction_votes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  prediction_id text not null references public.predictions (id) on delete cascade,
  vote text not null check (vote in ('yes', 'no')),
  created_at timestamptz not null default now(),
  primary key (user_id, prediction_id)
);
create index prediction_votes_prediction_idx on public.prediction_votes (prediction_id);

-- Daily bull/bear sentiment on a stock page: one vote per user, ticker and day.
create table public.sentiment_votes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  symbol text not null references public.tickers (symbol),
  day date not null default current_date,
  vote text not null check (vote in ('bull', 'bear')),
  primary key (user_id, symbol, day)
);
create index sentiment_votes_symbol_day_idx on public.sentiment_votes (symbol, day);

-- One reaction per user per target. Posts and comments arrive in Phase 3.
create table public.reactions (
  user_id uuid not null references public.profiles (id) on delete cascade,
  target_type text not null check (target_type in ('event', 'post', 'comment')),
  target_id text not null,
  kind text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, target_type, target_id)
);
create index reactions_target_idx on public.reactions (target_type, target_id);

create table public.notification_prefs (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  high_impact boolean not null default true,
  watchlist_events boolean not null default true,
  story_updates boolean not null default true,
  daily_briefing boolean not null default true,
  briefing_time time not null default '08:30',
  timezone text not null default 'America/New_York',
  quiet_start time default '22:00',
  quiet_end time default '07:00',
  daily_push_cap smallint not null default 3 check (daily_push_cap between 0 and 10),
  updated_at timestamptz not null default now()
);
create trigger notification_prefs_touch before update on public.notification_prefs for each row execute function public.touch_updated_at();

------------------------------------------------------------------------------
-- New users: create their profile, stats, default watchlist and preferences.
-- Same pattern Supabase recommends (trigger on auth.users, security definer, empty search_path).
------------------------------------------------------------------------------

create or replace function public.handle_new_user() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, avatar_seed) values (new.id, abs(hashtext(new.id::text)) % 64);
  insert into public.profile_private (user_id) values (new.id);
  insert into public.user_stats (user_id) values (new.id);
  insert into public.watchlists (user_id, is_default) values (new.id, true);
  insert into public.notification_prefs (user_id) values (new.id);
  return new;
end
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

------------------------------------------------------------------------------
-- Row Level Security
------------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.profile_private enable row level security;
alter table public.user_stats enable row level security;
alter table public.follows enable row level security;
alter table public.watchlists enable row level security;
alter table public.watchlist_items enable row level security;
alter table public.holdings enable row level security;
alter table public.saved_events enable row level security;
alter table public.story_follows enable row level security;
alter table public.prediction_votes enable row level security;
alter table public.sentiment_votes enable row level security;
alter table public.reactions enable row level security;
alter table public.notification_prefs enable row level security;

-- Profiles: public cards; owners edit their own, but never their plan or role.
create policy "Profiles are public" on public.profiles for select to anon, authenticated using (true);
create policy "Owners update their profile" on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
revoke update on public.profiles from anon, authenticated;
grant update (handle, display_name, bio, avatar_seed) on public.profiles to authenticated;

create policy "Owners read private settings" on public.profile_private for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Owners update private settings" on public.profile_private for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Stats are public (percentages only); only the server writes them.
create policy "Stats are public" on public.user_stats for select to anon, authenticated using (true);

create policy "Follows are public" on public.follows for select to anon, authenticated using (true);
create policy "Users follow as themselves" on public.follows for insert to authenticated
  with check ((select auth.uid()) = follower_id);
create policy "Users unfollow as themselves" on public.follows for delete to authenticated
  using ((select auth.uid()) = follower_id);

-- Owner-only tables.
create policy "Owners manage watchlists" on public.watchlists for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Owners manage watchlist items" on public.watchlist_items for all to authenticated
  using (exists (select 1 from public.watchlists w where w.id = watchlist_id and w.user_id = (select auth.uid())))
  with check (exists (select 1 from public.watchlists w where w.id = watchlist_id and w.user_id = (select auth.uid())));
create policy "Owners manage holdings" on public.holdings for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Owners manage saved events" on public.saved_events for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Owners manage story follows" on public.story_follows for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Owners manage sentiment votes" on public.sentiment_votes for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Owners manage reactions" on public.reactions for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Owners manage notification prefs" on public.notification_prefs for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Prediction votes: one vote, no changing it after the fact, and none after resolution.
create policy "Owners read their votes" on public.prediction_votes for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Owners vote before resolution" on public.prediction_votes for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.predictions p where p.id = prediction_id and p.outcome is null and p.resolves_at > now())
  );

-- Aggregates the feed can show without exposing who voted.
create or replace function public.prediction_tallies(ids text[])
returns table (prediction_id text, yes_votes bigint, total_votes bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select v.prediction_id, count(*) filter (where v.vote = 'yes'), count(*)
  from public.prediction_votes v
  where v.prediction_id = any (ids)
  group by v.prediction_id
$$;
grant execute on function public.prediction_tallies(text[]) to anon, authenticated;

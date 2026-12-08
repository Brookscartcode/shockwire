-- SHOCKWIRE Floor: posts, polls, comments, the AI Coach, moderation and reports (BUILD_PROMPT 6, 10.3, 10.4).
--
-- Writes that need validation the database can't do on its own (computed P/L, the day-range check,
-- moderation) go through the server with the service role, so clients can't forge them even with the
-- public anon key. Clients may still read under RLS and manage their own reactions, poll votes, follows
-- and reports directly.

alter table public.profiles add column if not exists is_sample boolean not null default false;

------------------------------------------------------------------------------
-- Posts
------------------------------------------------------------------------------

create table public.posts (
  id text primary key default gen_random_uuid()::text,
  author_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (type in ('trade', 'idea', 'lesson', 'poll')),
  ticker text references public.tickers (symbol),
  title text check (char_length(title) <= 120),
  body text not null default '' check (char_length(body) <= 2000),
  thesis text check (char_length(thesis) <= 1000),
  outcome text check (char_length(outcome) <= 1000),
  -- Trade ticket. P/L is computed by the server, never typed. Open positions keep pnl_pct null.
  direction text check (direction in ('long', 'short')),
  instrument text check (instrument in ('shares', 'option')),
  option_strike numeric check (option_strike > 0),
  option_expiry date,
  option_right text check (option_right in ('call', 'put')),
  entry_at timestamptz,
  entry_price numeric check (entry_price > 0),
  exit_at timestamptz,
  exit_price numeric check (exit_price > 0),
  size_pct numeric check (size_pct > 0 and size_pct <= 100),
  pnl_pct numeric,
  outside_range boolean not null default false,
  emotion_tag text,
  verified boolean not null default false,
  -- Moderation
  status text not null default 'published' check (status in ('published', 'review', 'blocked', 'removed')),
  moderation jsonb not null default '{}',
  -- Counters kept by triggers
  comment_count integer not null default 0,
  helpful_count integer not null default 0,
  reaction_counts jsonb not null default '{}',
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (type <> 'trade' or (ticker is not null and direction is not null and instrument is not null
    and entry_at is not null and entry_price is not null and emotion_tag is not null)),
  check ((exit_at is null) = (exit_price is null)),
  check (instrument is distinct from 'option' or (option_strike is not null and option_expiry is not null and option_right is not null))
);
create trigger posts_touch before update on public.posts for each row execute function public.touch_updated_at();
create index posts_created_idx on public.posts (created_at desc) where status = 'published';
create index posts_author_idx on public.posts (author_id, created_at desc);
create index posts_ticker_idx on public.posts (ticker, created_at desc);
create index posts_status_idx on public.posts (status) where status = 'review';

create table public.poll_options (
  id bigint generated always as identity primary key,
  post_id text not null references public.posts (id) on delete cascade,
  position smallint not null,
  label text not null check (char_length(label) between 1 and 60),
  -- Seeded sample polls start with counts; real votes add to them.
  votes integer not null default 0,
  unique (post_id, position)
);

create table public.poll_votes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  post_id text not null references public.posts (id) on delete cascade,
  option_id bigint not null references public.poll_options (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

------------------------------------------------------------------------------
-- Comments: two levels, optional structured feedback
------------------------------------------------------------------------------

create table public.comments (
  id text primary key default gen_random_uuid()::text,
  post_id text not null references public.posts (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  parent_id text references public.comments (id) on delete cascade,
  body text not null default '' check (char_length(body) <= 1000),
  is_feedback boolean not null default false,
  did_well text check (char_length(did_well) <= 500),
  do_better text check (char_length(do_better) <= 500),
  helpful boolean not null default false,
  status text not null default 'published' check (status in ('published', 'review', 'blocked', 'removed')),
  moderation jsonb not null default '{}',
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  check (not is_feedback or (did_well is not null or do_better is not null)),
  check (is_feedback or char_length(body) > 0)
);
create index comments_post_idx on public.comments (post_id, created_at);
create index comments_author_idx on public.comments (author_id);

-- Replies may only answer a top-level comment on the same post.
create or replace function public.comments_check_parent() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  parent record;
begin
  if new.parent_id is null then
    return new;
  end if;
  select post_id, parent_id into parent from public.comments where id = new.parent_id;
  if parent.post_id is distinct from new.post_id then
    raise exception 'reply must be on the same post' using errcode = '23514';
  end if;
  if parent.parent_id is not null then
    raise exception 'replies go two levels deep at most' using errcode = '23514';
  end if;
  return new;
end
$$;
create trigger comments_check_parent before insert on public.comments
  for each row execute function public.comments_check_parent();

------------------------------------------------------------------------------
-- AI Coach, usage counters, reports and moderation log
------------------------------------------------------------------------------

create table public.ai_reviews (
  id uuid primary key default gen_random_uuid(),
  post_id text not null unique references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  verdict text not null,
  payload jsonb not null,
  model text not null,
  prompt_version text not null,
  is_canned boolean not null default false,
  visibility text not null default 'private' check (visibility in ('private', 'public')),
  created_at timestamptz not null default now()
);

create table public.ai_usage (
  user_id uuid not null references public.profiles (id) on delete cascade,
  feature text not null,
  period date not null,
  count integer not null default 0,
  primary key (user_id, feature, period)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  target_type text not null check (target_type in ('post', 'comment')),
  target_id text not null,
  reason text not null,
  note text check (char_length(note) <= 500),
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  resolved_by uuid references public.profiles (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (reporter_id, target_type, target_id)
);
create index reports_open_idx on public.reports (target_type, target_id) where status = 'open';

create table public.moderation_actions (
  id bigint generated always as identity primary key,
  target_type text not null check (target_type in ('post', 'comment')),
  target_id text not null,
  action text not null check (action in ('allow', 'review', 'block', 'remove', 'restore', 'dismiss')),
  source text not null check (source in ('heuristics', 'ai', 'admin', 'reports')),
  actor_id uuid references public.profiles (id) on delete set null,
  reasons text[] not null default '{}',
  note text,
  model text,
  created_at timestamptz not null default now()
);
create index moderation_actions_target_idx on public.moderation_actions (target_type, target_id);

------------------------------------------------------------------------------
-- Counters and realtime notifications
------------------------------------------------------------------------------

-- Comment and helpful counts move by deltas, so seeded sample counts stay intact.
create or replace function public.comments_count() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  was_live boolean := tg_op <> 'INSERT' and old.status = 'published';
  is_live boolean := tg_op <> 'DELETE' and new.status = 'published';
  was_helpful boolean := tg_op <> 'INSERT' and old.status = 'published' and old.helpful;
  is_helpful boolean := tg_op <> 'DELETE' and new.status = 'published' and new.helpful;
  pid text := coalesce(new.post_id, old.post_id);
begin
  if was_live is distinct from is_live or was_helpful is distinct from is_helpful then
    update public.posts
      set comment_count = greatest(0, comment_count + (is_live::int - was_live::int)),
          helpful_count = greatest(0, helpful_count + (is_helpful::int - was_helpful::int))
      where id = pid;
  end if;
  perform pg_notify('floor', json_build_object(
    'kind', 'comment', 'op', lower(tg_op), 'post_id', pid, 'id', coalesce(new.id, old.id),
    'live', is_live or was_live)::text);
  return null;
end
$$;
create trigger comments_count after insert or update or delete on public.comments
  for each row execute function public.comments_count();

create or replace function public.post_reactions_count() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op in ('DELETE', 'UPDATE') and old.target_type = 'post' then
    update public.posts
      set reaction_counts = jsonb_set(reaction_counts, array[old.kind],
        to_jsonb(greatest(0, coalesce((reaction_counts ->> old.kind)::int, 0) - 1)))
      where id = old.target_id;
  end if;
  if tg_op in ('INSERT', 'UPDATE') and new.target_type = 'post' then
    update public.posts
      set reaction_counts = jsonb_set(reaction_counts, array[new.kind],
        to_jsonb(coalesce((reaction_counts ->> new.kind)::int, 0) + 1))
      where id = new.target_id;
  end if;
  if coalesce(new.target_type, old.target_type) = 'post' then
    perform pg_notify('floor', json_build_object(
      'kind', 'reaction', 'post_id', coalesce(new.target_id, old.target_id))::text);
  end if;
  return null;
end
$$;
create trigger post_reactions_count after insert or update or delete on public.reactions
  for each row execute function public.post_reactions_count();

create or replace function public.poll_votes_count() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.poll_options set votes = votes + 1 where id = new.option_id;
  elsif tg_op = 'DELETE' then
    update public.poll_options set votes = greatest(0, votes - 1) where id = old.option_id;
  end if;
  return null;
end
$$;
create trigger poll_votes_count after insert or delete on public.poll_votes
  for each row execute function public.poll_votes_count();

-- A poll vote must name an option of that poll.
create or replace function public.poll_votes_check() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.poll_options o where o.id = new.option_id and o.post_id = new.post_id) then
    raise exception 'option does not belong to this poll' using errcode = '23514';
  end if;
  return new;
end
$$;
create trigger poll_votes_check before insert on public.poll_votes
  for each row execute function public.poll_votes_check();

------------------------------------------------------------------------------
-- Row Level Security
------------------------------------------------------------------------------

alter table public.posts enable row level security;
alter table public.poll_options enable row level security;
alter table public.poll_votes enable row level security;
alter table public.comments enable row level security;
alter table public.ai_reviews enable row level security;
alter table public.ai_usage enable row level security;
alter table public.reports enable row level security;
alter table public.moderation_actions enable row level security;

-- Published posts are public; authors also see their own held or blocked posts. Writes go through the server.
create policy "Published posts are public" on public.posts for select to anon, authenticated
  using (status = 'published' or author_id = (select auth.uid()));
-- Authors may delete their own post.
create policy "Authors delete their posts" on public.posts for delete to authenticated
  using (author_id = (select auth.uid()));

create policy "Poll options are public" on public.poll_options for select to anon, authenticated
  using (exists (select 1 from public.posts p where p.id = post_id and p.status = 'published'));

create policy "Owners read their poll votes" on public.poll_votes for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Owners vote once on published polls" on public.poll_votes for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.posts p where p.id = post_id and p.type = 'poll' and p.status = 'published')
  );

create policy "Published comments are public" on public.comments for select to anon, authenticated
  using (status = 'published' or author_id = (select auth.uid()));
create policy "Authors delete their comments" on public.comments for delete to authenticated
  using (author_id = (select auth.uid()));

-- Debriefs: the author's own, or ones the author published.
create policy "Reviews are private unless published" on public.ai_reviews for select to anon, authenticated
  using (visibility = 'public' or user_id = (select auth.uid()));

create policy "Owners read their AI usage" on public.ai_usage for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users report as themselves" on public.reports for insert to authenticated
  with check ((select auth.uid()) = reporter_id and status = 'open' and resolved_by is null);
create policy "Reporters read their reports" on public.reports for select to authenticated
  using ((select auth.uid()) = reporter_id);

-- moderation_actions: no policies, so only the service role (admin console) can read or write it.

-- Column grants: clients can't touch counters or moderation fields even where a policy would allow a write.
revoke insert, update on public.posts, public.comments, public.poll_options, public.ai_reviews, public.ai_usage
  from anon, authenticated;
revoke update on public.poll_votes, public.reports from anon, authenticated;

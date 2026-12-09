-- Phase 4: subscriptions, entitlement counters, alerts, ads, affiliates and referrals (BUILD_PROMPT 9).
-- Stripe is the source of truth for billing. These tables mirror it from webhooks; only the service
-- role writes them. profiles.plan is a cache of the effective plan, kept by the webhook handler.

------------------------------------------------------------------------------
-- Billing
------------------------------------------------------------------------------

create table public.billing_customers (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  customer_id text not null unique,
  created_at timestamptz not null default now()
);

create table public.subscriptions (
  id text primary key, -- Stripe subscription id
  user_id uuid not null references public.profiles (id) on delete cascade,
  customer_id text not null,
  plan text not null check (plan in ('pro', 'elite')),
  interval text not null check (interval in ('month', 'year')),
  status text not null check (status in ('trialing', 'active', 'past_due', 'unpaid', 'canceled', 'incomplete', 'incomplete_expired', 'paused')),
  price_id text not null,
  -- The price's lookup key (config/plans.ts billing.lookupKeys), when it has one.
  lookup_key text,
  -- Started on the founding price. Sticky: a founding seat stays claimed even after a plan change.
  founding boolean not null default false,
  trial_end timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  canceled_at timestamptz,
  -- Set when a payment fails: paid features stay on until then (config/plans.ts billing.graceDays).
  grace_until timestamptz,
  -- The Stripe event time of the last change applied, so out-of-order deliveries can't roll state back.
  last_event_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index subscriptions_user_idx on public.subscriptions (user_id, updated_at desc);
create trigger subscriptions_touch before update on public.subscriptions for each row execute function public.touch_updated_at();

-- The plan a user is entitled to right now: the best live subscription, a failed one still inside its
-- grace period, or, for accounts that never subscribed, the plan set on the profile (comped and sample
-- accounts). Every server-side entitlement check goes through this.
create or replace function public.effective_plan(uid uuid) returns text
  language sql stable security definer set search_path = public as $$
  select coalesce(
    (select s.plan from public.subscriptions s
      where s.user_id = uid
        and (s.status in ('active', 'trialing') or (s.status in ('past_due', 'unpaid') and s.grace_until > now()))
      order by case s.plan when 'elite' then 2 else 1 end desc
      limit 1),
    case when exists (select 1 from public.subscriptions s where s.user_id = uid) then 'free'
         else (select p.plan from public.profiles p where p.id = uid) end,
    'free')
$$;
revoke execute on function public.effective_plan(uuid) from public;
grant execute on function public.effective_plan(uuid) to authenticated, service_role;

-- Every webhook event processed, by Stripe event id. Inserted in the same transaction as its effects,
-- so a replay is a no-op and a failed attempt leaves nothing behind for the retry.
create table public.webhook_events (
  id text primary key,
  type text not null,
  event_created_at timestamptz not null,
  processed_at timestamptz not null default now(),
  summary jsonb not null default '{}'
);

-- Usage that counts distinct things per period (explainers opened per day, exports per day).
create table public.usage_counters (
  user_id uuid not null references public.profiles (id) on delete cascade,
  feature text not null,
  period date not null,
  key text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, feature, period, key)
);

------------------------------------------------------------------------------
-- Alerts (delivery arrives with notifications in Phase 5)
------------------------------------------------------------------------------

create table public.alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('price', 'event')),
  symbol text not null references public.tickers (symbol) on delete cascade,
  condition text check (condition in ('above', 'below')),
  threshold numeric(14, 4) check (threshold > 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check ((kind = 'price') = (condition is not null and threshold is not null))
);
create index alerts_user_idx on public.alerts (user_id, created_at desc);

------------------------------------------------------------------------------
-- Referrals: give a month of Pro, get a month of Pro once the friend pays
------------------------------------------------------------------------------

alter table public.profiles add column referral_code text unique
  default lower(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))
  check (referral_code ~ '^[a-z0-9]{6,12}$');
update public.profiles set referral_code = lower(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)) where referral_code is null;
alter table public.profiles alter column referral_code set not null;

create table public.referrals (
  referee_id uuid primary key references public.profiles (id) on delete cascade,
  referrer_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'signed_up' check (status in ('signed_up', 'rewarded')),
  created_at timestamptz not null default now(),
  rewarded_at timestamptz,
  check (referee_id <> referrer_id)
);
create index referrals_referrer_idx on public.referrals (referrer_id);

-- Months of Pro granted outside a paid subscription (referral rewards). Applied as a Stripe customer
-- balance credit when billing is live; recorded here either way.
create table public.billing_credits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  source text not null check (source in ('referral_referrer', 'referral_referee')),
  referral_id uuid references public.profiles (id) on delete set null,
  months smallint not null default 1,
  amount_cents integer not null,
  applied boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, source, referral_id)
);

------------------------------------------------------------------------------
-- Internal ad server (free plan only)
------------------------------------------------------------------------------

create table public.ad_campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  advertiser text not null check (char_length(advertiser) between 1 and 60),
  headline text not null check (char_length(headline) between 1 and 90),
  body text not null default '' check (char_length(body) <= 200),
  cta text not null default 'Learn more' check (char_length(cta) between 1 and 24),
  url text not null check (url ~ '^https://'),
  placements text[] not null check (placements <@ array['feed', 'movers', 'briefing']::text[] and cardinality(placements) > 0),
  tabs text[] not null default '{}',
  categories text[] not null default '{}',
  countries text[] not null default '{}',
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  daily_cap_per_viewer smallint not null default 3 check (daily_cap_per_viewer between 1 and 20),
  weight smallint not null default 1 check (weight between 1 and 10),
  active boolean not null default true,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger ad_campaigns_touch before update on public.ad_campaigns for each row execute function public.touch_updated_at();

create table public.ad_events (
  id bigint generated always as identity primary key,
  campaign_id uuid not null references public.ad_campaigns (id) on delete cascade,
  kind text not null check (kind in ('impression', 'click')),
  placement text not null,
  -- A salted hash of the viewer (account id or anonymous cookie): enough for frequency caps, not identity.
  viewer_hash text not null,
  day date not null default current_date,
  created_at timestamptz not null default now()
);
create index ad_events_cap_idx on public.ad_events (viewer_hash, day, campaign_id) where kind = 'impression';
create index ad_events_campaign_idx on public.ad_events (campaign_id, kind);

------------------------------------------------------------------------------
-- Affiliate partners (off until a partner is signed)
------------------------------------------------------------------------------

create table public.affiliate_partners (
  id text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
  name text not null,
  kind text not null check (kind in ('broker', 'tool', 'book', 'course')),
  url text not null check (url ~ '^https://'),
  placements text[] not null check (placements <@ array['onboarding', 'stock']::text[]),
  blurb text not null default '',
  enabled boolean not null default false,
  is_sample boolean not null default false,
  updated_at timestamptz not null default now()
);
create trigger affiliate_partners_touch before update on public.affiliate_partners for each row execute function public.touch_updated_at();

create table public.affiliate_clicks (
  id bigint generated always as identity primary key,
  partner_id text not null references public.affiliate_partners (id) on delete cascade,
  placement text not null,
  symbol text,
  viewer_hash text not null,
  created_at timestamptz not null default now()
);
create index affiliate_clicks_partner_idx on public.affiliate_clicks (partner_id, created_at desc);

------------------------------------------------------------------------------
-- Row Level Security
------------------------------------------------------------------------------

alter table public.billing_customers enable row level security;
alter table public.subscriptions enable row level security;
alter table public.webhook_events enable row level security;
alter table public.usage_counters enable row level security;
alter table public.alerts enable row level security;
alter table public.referrals enable row level security;
alter table public.billing_credits enable row level security;
alter table public.ad_campaigns enable row level security;
alter table public.ad_events enable row level security;
alter table public.affiliate_partners enable row level security;
alter table public.affiliate_clicks enable row level security;

create policy "Owners read their billing customer" on public.billing_customers for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Owners read their subscriptions" on public.subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Owners read their usage" on public.usage_counters for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Owners read their alerts" on public.alerts for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Owners delete their alerts" on public.alerts for delete to authenticated
  using (user_id = (select auth.uid()));
create policy "Owners read referrals they made or joined through" on public.referrals for select to authenticated
  using (referrer_id = (select auth.uid()) or referee_id = (select auth.uid()));
create policy "Owners read their credits" on public.billing_credits for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Enabled partners are public" on public.affiliate_partners for select to anon, authenticated
  using (enabled);
-- webhook_events, ad_campaigns, ad_events and affiliate_clicks: service role only (no policies).

-- Alerts are created through the server, which enforces plan limits.
revoke insert, update on public.alerts from anon, authenticated;
revoke insert, update, delete on public.billing_customers, public.subscriptions, public.usage_counters,
  public.referrals, public.billing_credits from anon, authenticated;

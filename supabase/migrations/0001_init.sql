-- GovDealFinder initial schema
-- Apply in the Supabase SQL editor, or via `supabase db push` if you link the CLI.

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

-- ---------------------------------------------------------------------------
-- opportunities: mirror of SAM.gov Opportunities API v2 records we've scraped
-- ---------------------------------------------------------------------------
create table if not exists opportunities (
  notice_id             text primary key,
  title                 text not null,
  solicitation_number   text,
  department            text,
  sub_tier              text,
  office                text,
  full_parent_path      text,
  notice_type           text,
  base_type             text,
  archive_type          text,
  archive_date          date,
  posted_date           date,
  response_deadline     timestamptz,
  naics_code            text,
  classification_code   text,
  set_aside_code        text,
  set_aside_description text,
  active                boolean not null default true,
  ui_link               text,
  description           text,
  place_of_performance  jsonb,
  point_of_contact      jsonb,
  award                 jsonb,
  resource_links        jsonb,
  raw                   jsonb not null,
  first_seen_at         timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create index if not exists idx_opportunities_naics on opportunities (naics_code);
create index if not exists idx_opportunities_posted_date on opportunities (posted_date desc);
create index if not exists idx_opportunities_response_deadline on opportunities (response_deadline);
create index if not exists idx_opportunities_set_aside on opportunities (set_aside_code);
create index if not exists idx_opportunities_active on opportunities (active);
create index if not exists idx_opportunities_title_trgm on opportunities using gin (title gin_trgm_ops);

-- ---------------------------------------------------------------------------
-- scrape_state: cursor bookkeeping so the scraper only pulls new/changed data
-- ---------------------------------------------------------------------------
create table if not exists scrape_state (
  key             text primary key,
  last_posted_date date,
  updated_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- subscriptions: email alerts for saved search filters (double opt-in)
-- ---------------------------------------------------------------------------
create table if not exists subscriptions (
  id                 uuid primary key default gen_random_uuid(),
  email              text not null,
  filters            jsonb not null default '{}'::jsonb,
  confirmed          boolean not null default false,
  unsubscribe_token  uuid not null default gen_random_uuid(),
  created_at         timestamptz not null default now(),
  last_notified_at   timestamptz
);

create index if not exists idx_subscriptions_confirmed on subscriptions (confirmed);

-- ---------------------------------------------------------------------------
-- sent_notifications: dedupe so a subscriber never gets the same notice twice
-- ---------------------------------------------------------------------------
create table if not exists sent_notifications (
  subscription_id uuid not null references subscriptions(id) on delete cascade,
  notice_id       text not null references opportunities(notice_id) on delete cascade,
  sent_at         timestamptz not null default now(),
  primary key (subscription_id, notice_id)
);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table opportunities enable row level security;
drop policy if exists "Public read access" on opportunities;
create policy "Public read access" on opportunities for select using (true);
-- No insert/update/delete policy for anon/authenticated: only the service-role
-- key (used by the scraper, never exposed to the browser) can write.

alter table subscriptions enable row level security;
drop policy if exists "Anyone can subscribe" on subscriptions;
create policy "Anyone can subscribe" on subscriptions for insert with check (true);
-- No select/update/delete policy for anon: subscribers cannot read/enumerate
-- other people's emails. Confirmation/unsubscribe happen via the RPCs below,
-- which run as the function owner (security definer) and bypass RLS safely.

alter table scrape_state enable row level security;
-- No policies at all: only the service-role key (scraper) can touch this.

alter table sent_notifications enable row level security;
-- No policies at all: only the service-role key (notifier) can touch this.

-- ---------------------------------------------------------------------------
-- RPCs used by the frontend for confirm / unsubscribe links, callable with
-- the public anon key without granting broad table access.
-- ---------------------------------------------------------------------------
create or replace function confirm_subscription(p_token uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_found boolean;
begin
  update subscriptions
     set confirmed = true
   where unsubscribe_token = p_token
     and confirmed = false
  returning true into v_found;

  return coalesce(v_found, false);
end;
$$;

create or replace function unsubscribe(p_token uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted int;
begin
  delete from subscriptions where unsubscribe_token = p_token;
  get diagnostics v_deleted = row_count;
  return v_deleted > 0;
end;
$$;

revoke all on function confirm_subscription(uuid) from public;
revoke all on function unsubscribe(uuid) from public;
grant execute on function confirm_subscription(uuid) to anon, authenticated;
grant execute on function unsubscribe(uuid) to anon, authenticated;

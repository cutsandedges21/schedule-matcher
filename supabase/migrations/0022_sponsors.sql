-- supabase/migrations/0022_sponsors.sql
--
-- "Where to meet": local businesses near a campus, shown where a group has just
-- found or agreed on a time. They pay for the spot, so every card says
-- Sponsored and each of them is sent a count once a month.
--
--   sponsors                 what a card shows. Written by hand in the SQL
--                            Editor, see SPONSORS.md. Students read the live ones
--   sponsor_events           one row per view and per tap, same shape as
--                            app_events (0009): the app writes, only we read
--   sponsor_monthly_stats()  views and clicks for one sponsor in one month
--
-- A sponsor is sent totals and never learns who looked.

create table public.sponsors (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  category    text not null,
  campus      text not null,
  logo_url    text not null,
  deal_text   text,
  link_url    text not null,
  address     text not null,
  -- Off until somebody switches it on, so a half-filled row never goes live.
  active      boolean not null default false,
  starts_at   timestamptz not null default now(),
  -- Null: until it is switched off.
  ends_at     timestamptz,
  created_at  timestamptz not null default now(),
  constraint sponsors_name_length check (char_length(btrim(name)) between 1 and 60),
  -- Plain lower case, no accents. Otherwise 'Café' and 'cafe' would count as two
  -- kinds of business and both could be live. The card capitalises it.
  constraint sponsors_category_plain_lowercase check (
    category ~ '^[a-z0-9]+([ -][a-z0-9]+)*$' and char_length(category) <= 30
  ),
  constraint sponsors_campus check (campus in ('vanier', 'dawson')),
  constraint sponsors_deal_length check (deal_text is null or char_length(btrim(deal_text)) between 1 and 80),
  constraint sponsors_address_length check (char_length(btrim(address)) between 1 and 120),
  constraint sponsors_link_url check (
    link_url ~* '^https?://[^[:space:]/?#]+[^[:space:]]*$' and char_length(link_url) <= 1000
  ),
  -- A file in public/ ('/sponsors/cafe.png'), or our own Supabase storage. An
  -- image on the sponsor's server would hand them the IP address of every
  -- student who sees the card, and the privacy policy says nobody gets that.
  constraint sponsors_logo_hosted_by_us check (
    logo_url ~ '^(/[^/[:space:]]|https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/)[^[:space:]]*$'
    and char_length(logo_url) <= 1000
  ),
  constraint sponsors_dates check (ends_at is null or ends_at > starts_at)
);

-- One live sponsor per kind of business per campus: a cafe pays to be the cafe.
create unique index sponsors_one_active_per_category on public.sponsors (campus, category) where active;

create table public.sponsor_events (
  id          uuid primary key default gen_random_uuid(),
  sponsor_id  uuid not null references public.sponsors(id) on delete cascade,
  -- Cleared when a student deletes their account. The row stays as a plain
  -- count, so a month that was already sent out keeps its numbers.
  user_id     uuid references auth.users(id) on delete set null,
  event_type  text not null check (event_type in ('view', 'click')),
  created_at  timestamptz not null default now()
);

-- One view per student per sponsor per day, on Montreal's clock, however many
-- phones they open it on. Every tap counts.
create unique index sponsor_events_one_view_a_day
  on public.sponsor_events (sponsor_id, user_id, ((created_at at time zone 'America/Toronto')::date))
  where event_type = 'view';

create index sponsor_events_sponsor_time_idx on public.sponsor_events (sponsor_id, created_at);

-- ---------------------------------------------------------------------------
-- Who can do what
-- ---------------------------------------------------------------------------

alter table public.sponsors       enable row level security;
alter table public.sponsor_events enable row level security;

create policy sponsors_select on public.sponsors
  for select to authenticated
  using (active and starts_at <= now() and (ends_at is null or ends_at > now()));

-- Writing is for the service role and the SQL Editor, which bypass RLS.
revoke insert, update, delete on public.sponsors from anon, authenticated;

create policy sponsor_events_insert on public.sponsor_events
  for insert to authenticated
  with check (
    user_id = auth.uid()
    -- The policy above applies in here too, so: a sponsor this student can see.
    and exists (select 1 from public.sponsors s where s.id = sponsor_events.sponsor_id)
  );

-- No select policy, for the reason in 0009: nobody needs to read this from the
-- app. So the client must not chain `.select()` onto the insert either.
--
-- And only three columns can be written. A student who could set created_at
-- could backdate their way past one view a day.
revoke all on public.sponsor_events from anon, authenticated;
grant insert (sponsor_id, user_id, event_type) on public.sponsor_events to authenticated;

-- ---------------------------------------------------------------------------
-- The numbers a sponsor is sent
-- ---------------------------------------------------------------------------

-- Any day of the month will do: sponsor_monthly_stats('<id>', '2027-01-01').
create or replace function public.sponsor_monthly_stats(sponsor_id uuid, month date)
returns table (views bigint, clicks bigint)
language sql
stable
set search_path = public
as $$
  select
    count(*) filter (where e.event_type = 'view'),
    count(*) filter (where e.event_type = 'click')
  from public.sponsor_events e
  where e.sponsor_id = sponsor_monthly_stats.sponsor_id
    and e.created_at >= date_trunc('month', sponsor_monthly_stats.month::timestamp) at time zone 'America/Toronto'
    and e.created_at < (date_trunc('month', sponsor_monthly_stats.month::timestamp) + interval '1 month') at time zone 'America/Toronto';
$$;

revoke execute on function public.sponsor_monthly_stats(uuid, date) from public, anon, authenticated;
grant execute on function public.sponsor_monthly_stats(uuid, date) to service_role;

-- ---------------------------------------------------------------------------
-- One to switch on for screenshots
-- ---------------------------------------------------------------------------

-- Made up, and off. While it is on, every student at that campus sees it.
insert into public.sponsors (name, category, campus, logo_url, deal_text, link_url, address, active)
values (
  'Demo Café', 'cafe', 'vanier', '/sponsors/demo-cafe.svg', '10% off with student ID',
  'https://www.schedulematcher.app', '123 Demo Street, Saint-Laurent', false
);

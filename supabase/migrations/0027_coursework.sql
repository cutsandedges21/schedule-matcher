-- supabase/migrations/0027_coursework.sql
--
-- Tests and due dates from Omnivox.
--
--   coursework       one row per test, assignment, community event or day of the
--                    academic calendar
--   coursework_sync  who has this at all, how the last sync went, and the class
--                    schedule Omnivox showed, until the student has checked it
--
-- Rows arrive one way, the omnivox-ingest Edge Function. A student reads their
-- own, ticks them done, and can throw all of it away. Friends and space members
-- see nothing: there is no policy that lets them.
--
-- The class schedule is never written to `classes` from here. replace_schedule
-- replaces all of it, so the student looks first and saves it themselves.
--
-- A student without an enabled coursework_sync row has no sign of any of this
-- in the app. Nothing here creates such a row.
--
-- Safe to run twice.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.coursework (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  -- 'travail:<id>', 'lea:<hash>', 'event:<hash>' or 'calendar:<hash>', so the same
  -- thing arriving twice updates one row.
  source_id    text not null check (length(source_id) between 1 and 200),
  kind         text not null check (kind in ('test', 'assignment', 'event', 'calendar')),
  title        text not null check (length(btrim(title)) between 1 and 200),
  course_name  text check (length(course_name) <= 200),
  course_code  text check (length(course_code) <= 40),
  section      text check (length(section) <= 40),
  due_at       timestamptz not null,
  -- True for a test with no set time: due_at is then midnight in Montreal.
  all_day      boolean not null default false,
  done_at      timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint coursework_one_per_source unique (user_id, source_id)
);

create index if not exists coursework_by_due on public.coursework (user_id, due_at);

create table if not exists public.coursework_sync (
  user_id      uuid primary key references public.profiles(id) on delete cascade,
  enabled      boolean not null default false,
  status       text not null default 'ok' check (status in ('ok', 'error')),
  -- What this student does not want to see. 'homework' is no kind of its own: the
  -- app tells it by its title. While 'event' or 'calendar' is in here none of
  -- those are ever kept. The other three are kept, and not shown.
  hidden       text[] not null default '{event}'
               check (hidden <@ array['test', 'assignment', 'homework', 'event', 'calendar']),
  -- { term, missed, classes }, as Omnivox last had it. Null until there is one.
  schedule     jsonb,
  -- It changed since the student last looked at it.
  schedule_new boolean not null default false,
  last_ok_at   timestamptz,
  last_try_at  timestamptz
);

-- ---------------------------------------------------------------------------
-- Who can do what
-- ---------------------------------------------------------------------------

alter table public.coursework      enable row level security;
alter table public.coursework_sync enable row level security;

drop policy if exists coursework_select on public.coursework;
create policy coursework_select on public.coursework
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists coursework_update on public.coursework;
create policy coursework_update on public.coursework
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists coursework_sync_select on public.coursework_sync;
create policy coursework_sync_select on public.coursework_sync
  for select to authenticated
  using (user_id = auth.uid());

-- Ticking done is the only thing a student changes. A title or a date they
-- could edit would be overwritten by the next sync anyway.
revoke all on public.coursework, public.coursework_sync from anon, authenticated;
grant select on public.coursework, public.coursework_sync to authenticated;
grant update (done_at) on public.coursework to authenticated;
-- Said out loud: newer Supabase projects don't grant this by themselves.
grant select, insert, update, delete on public.coursework, public.coursework_sync to service_role;

-- ---------------------------------------------------------------------------
-- What the Edge Function calls. Service role only.
-- ---------------------------------------------------------------------------

-- Whether the app's own college calendar (migration 0020) says this already: a
-- day off, a day that runs another weekday, the first or last day of a term, or
-- a holiday in between. A deadline is always news, even on such a day.
create or replace function private.calendar_has_it(p_school text, p_day date, p_title text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(p_title, '') !~* '(deadline|date limite|drop|withdraw|abandon|register|registration|inscription|payment|paiement)'
    and (
      exists (select 1 from public.school_days as d where d.school = p_school and d.day = p_day)
      or exists (select 1 from public.school_terms as t where t.school = p_school and p_day in (t.first_day, t.last_day))
      or (
        p_title ~* '(holiday|closed|no class|break|cong|relache|ferm)'
        and exists (select 1 from public.school_terms as t where t.school = p_school)
        and not exists (select 1 from public.school_terms as t where t.school = p_school and p_day between t.first_day and t.last_day)
      )
    );
$$;

revoke execute on function private.calendar_has_it(text, date, text) from public, anon, authenticated;
grant execute on function private.calendar_has_it(text, date, text) to service_role;

-- Makes the student's list match what Omnivox has now, all or nothing, and
-- returns how many items were kept. Never touches done_at. `p_schedule` is null
-- when there was none to read, and then the last one stays.
create or replace function public.replace_coursework(p_user uuid, p_items jsonb, p_schedule jsonb default null)
returns integer
language plpgsql
set search_path = public
as $$
declare
  v_count integer;
  v_off text[];
  v_school text;
begin
  -- Locked, so a disconnect or a switch that happens meanwhile waits, then
  -- clears what this writes, instead of being undone by it.
  select array(select unnest(hidden) intersect select unnest(array['event', 'calendar']))
  into v_off from public.coursework_sync where user_id = p_user and enabled for update;
  if not found then
    raise exception 'coursework_not_enabled';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'coursework_bad_items';
  end if;
  if p_schedule is not null and jsonb_typeof(p_schedule -> 'classes') is distinct from 'array' then
    raise exception 'coursework_bad_schedule';
  end if;

  -- What the app's calendar already shows is left out here, so no screen has to.
  select school into v_school from public.profiles where id = p_user;
  select coalesce(jsonb_agg(item), '[]'::jsonb) into p_items
  from jsonb_array_elements(p_items) as item
  where item ->> 'kind' is distinct from 'calendar'
     or not private.calendar_has_it(v_school, ((item ->> 'due_at')::timestamptz at time zone 'America/Toronto')::date, item ->> 'title');

  -- distinct on: one insert may not touch the same row twice.
  insert into public.coursework as c
    (user_id, source_id, kind, title, course_name, course_code, section, due_at, all_day)
  select distinct on (item ->> 'source_id')
    p_user,
    item ->> 'source_id',
    item ->> 'kind',
    btrim(item ->> 'title'),
    nullif(btrim(item ->> 'course_name'), ''),
    nullif(btrim(item ->> 'course_code'), ''),
    nullif(btrim(item ->> 'section'), ''),
    (item ->> 'due_at')::timestamptz,
    coalesce((item ->> 'all_day')::boolean, false)
  from jsonb_array_elements(p_items) as item
  where coalesce(item ->> 'kind', '') <> all (v_off)
  order by item ->> 'source_id'
  on conflict on constraint coursework_one_per_source do update set
    kind        = excluded.kind,
    title       = excluded.title,
    course_name = excluded.course_name,
    course_code = excluded.course_code,
    section     = excluded.section,
    due_at      = excluded.due_at,
    all_day     = excluded.all_day,
    updated_at  = now();
  get diagnostics v_count = row_count;

  -- Cancelled. Not when nothing of its sort came in: that is far more often a
  -- bad moment at Omnivox than every teacher cancelling everything.
  delete from public.coursework as c
  where c.user_id = p_user
    and c.due_at > now()
    and exists (
      select 1 from jsonb_array_elements(p_items) as item
      -- A teacher can turn a test into an assignment, so those two are one sort.
      where replace(item ->> 'kind', 'test', 'assignment') = replace(c.kind, 'test', 'assignment')
    )
    and not exists (select 1 from jsonb_array_elements(p_items) as item where item ->> 'source_id' = c.source_id);

  delete from public.coursework
  where user_id = p_user and due_at < now() - interval '30 days';

  update public.coursework_sync
  set status = 'ok', last_ok_at = now(), last_try_at = now(),
      schedule_new = case when p_schedule is null or p_schedule = schedule then schedule_new else true end,
      schedule = coalesce(p_schedule, schedule)
  where user_id = p_user;

  return v_count;
end;
$$;

-- A sync that brought nothing back. The coursework stays as it was.
create or replace function public.mark_coursework_sync(p_user uuid, p_status text)
returns void
language plpgsql
set search_path = public
as $$
begin
  if p_status is distinct from 'error' then
    raise exception 'coursework_bad_status';
  end if;
  update public.coursework_sync
  set status = p_status, last_try_at = now()
  where user_id = p_user and enabled;
  if not found then
    raise exception 'coursework_not_enabled';
  end if;
end;
$$;

revoke execute on function public.replace_coursework(uuid, jsonb, jsonb) from public, anon, authenticated;
revoke execute on function public.mark_coursework_sync(uuid, text) from public, anon, authenticated;
grant execute on function public.replace_coursework(uuid, jsonb, jsonb) to service_role;
grant execute on function public.mark_coursework_sync(uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- What the student calls
-- ---------------------------------------------------------------------------

-- The student looked at the class schedule, whether they kept it or not, so it is
-- not offered again until Omnivox has another one.
create or replace function public.schedule_checked()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'You are not signed in.' using errcode = '28000';
  end if;
  update public.coursework_sync set schedule_new = false where user_id = auth.uid();
end;
$$;

revoke execute on function public.schedule_checked() from public, anon;
grant execute on function public.schedule_checked() to authenticated;

-- What to show. Community events and the academic calendar are cleared at once
-- when switched off. Switched on, they come with the next update: what is off is
-- never kept.
create or replace function public.show_coursework(p_what text, p_on boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'You are not signed in.' using errcode = '28000';
  end if;
  if p_on is null or p_what is null or p_what not in ('test', 'assignment', 'homework', 'event', 'calendar') then
    raise exception 'coursework_bad_kind';
  end if;
  update public.coursework_sync
  set hidden = case when p_on then array_remove(hidden, p_what) else array_append(array_remove(hidden, p_what), p_what) end
  where user_id = auth.uid() and enabled;
  if not found then
    raise exception 'coursework_not_enabled';
  end if;
  if not p_on and p_what in ('event', 'calendar') then
    delete from public.coursework where user_id = auth.uid() and kind = p_what;
  end if;
end;
$$;

revoke execute on function public.show_coursework(text, boolean) from public, anon;
grant execute on function public.show_coursework(text, boolean) to authenticated;

-- "Remove my Omnivox data". Off first, so a sync in flight can't fill it again.
-- security definer because a student has no delete right on either table; it
-- takes no arguments, so it can only ever mean the caller.
create or replace function public.disconnect_coursework()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'You are not signed in.' using errcode = '28000';
  end if;
  update public.coursework_sync
  set enabled = false, hidden = default, schedule = null, schedule_new = false
  where user_id = auth.uid();
  delete from public.coursework where user_id = auth.uid();
end;
$$;

revoke execute on function public.disconnect_coursework() from public, anon;
grant execute on function public.disconnect_coursework() to authenticated;

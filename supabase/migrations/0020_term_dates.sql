-- supabase/migrations/0020_term_dates.sql
--
-- Classes stop when the term does. Until now a saved timetable repeated every
-- week forever, so Find a time called everyone busy through winter break.
--
--   school_terms         first and last day of classes, per college per term
--   school_days          days off inside a term, each with its reason, and
--                        days that run another weekday's schedule
--   class_term_settings  a student's own dates, and their "I'm on break" switch
--
-- Everything resolves in one place, private.class_day_exceptions(). Both the
-- matching engine (through space_availability) and the overlap warning in
-- event invites (first_conflict) read it, so they cannot disagree.
--
-- THE RULE THAT STILL HOLDS: never call a time free unless the data says so.
-- A date outside every known term only counts as off when it sits BETWEEN two
-- known terms, or falls on or before the last term's `break_until`. If nobody
-- adds next year's dates, classes go back to counting as busy. They do not
-- silently turn a whole college free.
--
-- ADDING A TERM is two inserts (see the seed at the bottom), no deploy.

create table public.school_terms (
  school       text not null,
  term         text not null,
  name         text not null,
  first_day    date not null,
  last_day     date not null,
  -- The break after this term is known to last at least through this day.
  -- Only consulted while the next term is not in the table yet.
  break_until  date,
  primary key (school, term),
  constraint school_terms_order check (last_day > first_day),
  constraint school_terms_break check (break_until is null or break_until > last_day)
);

create table public.school_days (
  school           text not null,
  day              date not null,
  reason           text not null,
  -- Null: no classes. 1-7: classes run, on that weekday's schedule (Dawson's
  -- "Day change: Friday schedule").
  follows_weekday  smallint,
  primary key (school, day),
  constraint school_days_weekday check (follows_weekday is null or follows_weekday between 1 and 7),
  constraint school_days_reason check (char_length(btrim(reason)) between 1 and 80)
);

-- One student's own dates. Its own table rather than columns on profiles,
-- which every signed-in student can read.
create table public.class_term_settings (
  user_id     uuid primary key references public.profiles(id) on delete cascade,
  first_day   date,
  last_day    date,
  -- The break switch. No classes before this date. A date rather than a
  -- boolean, so a forgotten switch turns itself off.
  back_on     date,
  updated_at  timestamptz not null default now(),
  constraint class_term_settings_pair check ((first_day is null) = (last_day is null)),
  constraint class_term_settings_order check (last_day > first_day)
);

create trigger class_term_settings_touch_updated_at before update on public.class_term_settings
  for each row execute function private.touch_updated_at();

alter table public.school_terms        enable row level security;
alter table public.school_days         enable row level security;
alter table public.class_term_settings enable row level security;

create policy school_terms_select on public.school_terms for select to authenticated using (true);
create policy school_days_select on public.school_days for select to authenticated using (true);
create policy class_term_settings_own on public.class_term_settings
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

revoke insert, update, delete on public.school_terms from anon, authenticated;
revoke insert, update, delete on public.school_days from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Which weekday's classes run on a date
-- ---------------------------------------------------------------------------

-- Only the dates that differ from an ordinary week: `weekday` null means no
-- classes. In order of precedence:
--   1. the break switch
--   2. the student's own term dates. Past 90 days after their last day those
--      are stale, and the college's dates take over again
--   3. the college's terms
--   4. the college's days off and schedule swaps
create or replace function private.class_day_exceptions(p_user uuid, p_from date, p_to date)
returns table (day date, weekday smallint, reason text)
language sql
stable
security definer
set search_path = public
as $$
  with who as (
    select p.school, s.first_day, s.last_day, s.back_on
    from public.profiles p
    left join public.class_term_settings s on s.user_id = p.id
    where p.id = p_user
  ),
  dates as (
    select g::date as d from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') g
  ),
  resolved as (
    select
      dates.d,
      who.back_on is not null and dates.d < who.back_on as on_break,
      case
        when who.first_day is not null and dates.d <= who.last_day + 90
          then dates.d < who.first_day or dates.d > who.last_day
        when exists (
          select 1 from public.school_terms t
          where t.school = who.school and dates.d between t.first_day and t.last_day
        ) then false
        else exists (
          select 1 from public.school_terms t
          where t.school = who.school
            and t.last_day < dates.d
            and (
              dates.d <= t.break_until
              or exists (
                select 1 from public.school_terms n
                where n.school = who.school and n.first_day > dates.d
              )
            )
        )
      end as out_of_term,
      sd.day is not null as listed,
      sd.follows_weekday,
      sd.reason as day_reason
    from dates
    cross join who
    left join public.school_days sd on sd.school = who.school and sd.day = dates.d
  )
  select
    d,
    case when on_break or out_of_term then null else follows_weekday end,
    case
      when on_break then 'On break'
      when out_of_term and extract(month from d) in (12, 1) then 'Winter break'
      when out_of_term then 'Classes are over'
      else day_reason
    end
  from resolved
  where on_break or out_of_term or listed;
$$;

create or replace function private.class_weekday(p_user uuid, p_date date)
returns smallint
language sql
stable
security definer
set search_path = public
as $$
  select case
    when exists (select 1 from private.class_day_exceptions(p_user, p_date, p_date))
      then (select weekday from private.class_day_exceptions(p_user, p_date, p_date))
    else extract(isodow from p_date)::smallint
  end;
$$;

revoke execute on function private.class_day_exceptions(uuid, date, date) from public, anon, authenticated;
revoke execute on function private.class_weekday(uuid, date) from public, anon, authenticated;

-- The caller's own exceptions, with reasons: Home ("No classes today: Study
-- break") and the list on the availability screen.
create or replace function public.my_class_days(p_from date, p_to date)
returns table (day date, weekday smallint, reason text)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'You need to be signed in.' using errcode = '28000';
  end if;
  if p_to < p_from or p_to - p_from > 366 then
    raise exception 'Ask for a year at most.';
  end if;
  return query select e.day, e.weekday, e.reason from private.class_day_exceptions(auth.uid(), p_from, p_to) e;
end;
$$;

revoke execute on function public.my_class_days(date, date) from public, anon;
grant execute on function public.my_class_days(date, date) to authenticated;

-- ---------------------------------------------------------------------------
-- The two readers. Both are 0017's functions with only the class lookup changed.
-- `create or replace` keeps 0017's grants.
-- ---------------------------------------------------------------------------

create or replace function private.first_conflict(
  p_user uuid,
  p_starts timestamptz,
  p_ends timestamptz,
  p_ignore_event uuid default null
)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_zone text;
  v_local_start timestamp;
  v_local_end timestamp;
  v_start_minute integer;
  v_end_minute integer;
  v_hit text;
begin
  select coalesce(timezone, 'America/Toronto') into v_zone from public.profiles where id = p_user;
  v_zone := coalesce(v_zone, 'America/Toronto');
  v_local_start := p_starts at time zone v_zone;
  v_local_end := p_ends at time zone v_zone;

  if not exists (
    select 1 from public.availability_blocks
    where user_id = p_user and kind = 'free' and starts_at <= p_starts and ends_at >= p_ends
  ) and (
    v_local_end::date = v_local_start::date
    or (v_local_end::date = v_local_start::date + 1 and v_local_end::time = time '00:00')
  ) then
    v_start_minute := extract(hour from v_local_start)::integer * 60 + extract(minute from v_local_start)::integer;
    v_end_minute := case
      when v_local_end::date > v_local_start::date then 1440
      else extract(hour from v_local_end)::integer * 60 + extract(minute from v_local_end)::integer
    end;

    -- Null on a day with no classes, and `null = any(days)` matches nothing.
    select name into v_hit from public.classes
    where user_id = p_user
      and private.class_weekday(p_user, v_local_start::date) = any(days)
      and start_minute < v_end_minute
      and end_minute > v_start_minute
    order by start_minute
    limit 1;

    if v_hit is not null then
      return v_hit;
    end if;
  end if;

  select coalesce(label, 'busy time') into v_hit from public.availability_blocks
  where user_id = p_user and kind = 'busy' and starts_at < p_ends and ends_at > p_starts
  order by starts_at
  limit 1;

  if v_hit is not null then
    return v_hit;
  end if;

  select e.title into v_hit
  from public.space_events e
  join public.event_attendees a on a.event_id = e.id
  where a.user_id = p_user
    and a.response in ('going', 'maybe')
    and e.status = 'confirmed'
    and e.repeat_weekly_until is null
    and e.id is distinct from p_ignore_event
    and e.starts_at < p_ends
    and e.ends_at > p_starts
  order by e.starts_at
  limit 1;

  return v_hit;
end;
$$;


create or replace function public.space_availability(p_space_id uuid, p_from timestamptz, p_to timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_result jsonb;
begin
  perform private.require_space_role(p_space_id, 'member');

  if p_to <= p_from then
    raise exception 'The end of the range has to be after its start.';
  end if;
  if p_to - p_from > interval '63 days' then
    raise exception 'Search at most 62 days at a time.';
  end if;
  if p_from < now() - interval '8 days' or p_to > now() + interval '400 days' then
    raise exception 'Search within a year from today.';
  end if;

  select coalesce(jsonb_agg(member_json order by joined_at), '[]'::jsonb)
  into v_result
  from (
    select
      m.joined_at,
      case
        when m.share_level = 'hidden' and m.user_id <> v_uid then
          jsonb_build_object('user_id', m.user_id, 'share_level', 'hidden')
        else jsonb_build_object(
          'user_id', m.user_id,
          'share_level', m.share_level,
          'timezone', coalesce(p.timezone, 'America/Toronto'),
          'has_schedule',
            exists (select 1 from public.classes c where c.user_id = m.user_id)
            or exists (select 1 from public.availability_preferences ap where ap.user_id = m.user_id),
          'preferences', (
            select jsonb_build_object(
              'earliest_minute', ap.earliest_minute,
              'latest_minute', ap.latest_minute,
              'avoid_weekends', ap.avoid_weekends
            )
            from public.availability_preferences ap where ap.user_id = m.user_id
          ),
          'classes', coalesce((
            select jsonb_agg(jsonb_build_object(
              'days', c.days,
              'start_minute', c.start_minute,
              'end_minute', c.end_minute,
              'name', case when m.share_level = 'details' or m.user_id = v_uid then c.name end,
              'course_code', case when m.share_level = 'details' or m.user_id = v_uid then c.course_code end,
              'section', case when m.share_level = 'details' or m.user_id = v_uid then c.section end
            ))
            from public.classes c where c.user_id = m.user_id
          ), '[]'::jsonb),
          -- Dates whose classes are not simply that weekday's: off (weekday
          -- null), or swapped. Two days of slack either side covers any zone.
          'class_days', coalesce((
            select jsonb_agg(jsonb_build_object('date', cd.day, 'weekday', cd.weekday) order by cd.day)
            from private.class_day_exceptions(
              m.user_id,
              (p_from at time zone 'UTC')::date - 2,
              (p_to at time zone 'UTC')::date + 2
            ) cd
          ), '[]'::jsonb),
          'blocks', coalesce((
            select jsonb_agg(jsonb_build_object(
              'kind', b.kind,
              'starts_at', b.starts_at,
              'ends_at', b.ends_at,
              'label', case when m.share_level = 'details' or m.user_id = v_uid then b.label end
            ))
            from public.availability_blocks b
            where b.user_id = m.user_id
              and b.ends_at > p_from - interval '1 day'
              and b.starts_at < p_to + interval '1 day'
          ), '[]'::jsonb),
          'events', coalesce((
            select jsonb_agg(jsonb_build_object(
              'starts_at', e.starts_at,
              'ends_at', e.ends_at,
              'timezone', e.timezone,
              'repeat_weekly_until', e.repeat_weekly_until,
              -- Only this space's events are identified; the rest are just busy.
              'event_id', case when e.space_id = p_space_id then e.id end,
              'title', case when e.space_id = p_space_id then e.title end
            ))
            from public.space_events e
            join public.event_attendees a on a.event_id = e.id
            where a.user_id = m.user_id
              and a.response in ('going', 'maybe')
              and e.status = 'confirmed'
              and e.starts_at < p_to + interval '1 day'
              and (
                (e.repeat_weekly_until is null and e.ends_at > p_from - interval '1 day')
                or e.repeat_weekly_until >= (p_from at time zone 'UTC')::date - 1
              )
          ), '[]'::jsonb)
        )
      end as member_json
    from public.space_members m
    join public.profiles p on p.id = m.user_id
    where m.space_id = p_space_id
  ) members;

  return jsonb_build_object('members', v_result);
end;
$$;

-- ---------------------------------------------------------------------------
-- Members can invite, by default
-- ---------------------------------------------------------------------------

-- New spaces only. Existing owners keep whatever they have: false was the
-- default, so a deliberate "no" and an untouched setting look the same here.
alter table public.spaces alter column members_can_invite set default true;

-- ---------------------------------------------------------------------------
-- Seed: 2026-2027, day division
-- ---------------------------------------------------------------------------

-- Dawson: https://www.dawsoncollege.qc.ca/registrar/ (2026-2027 Academic
-- Calendar, Day Division, approved by the Board of Governors Feb 24, 2026).
-- Vanier: 2026 | 2027 Academic Calendar, https://www.vaniercollege.qc.ca/calendar
insert into public.school_terms (school, term, name, first_day, last_day, break_until) values
  ('dawson', 'fall-2026',   'Fall 2026',   '2026-08-20', '2026-12-09', null),
  -- Exams run to May 28 and regular classes resume in late August.
  ('dawson', 'winter-2027', 'Winter 2027', '2027-01-20', '2027-05-17', '2027-07-31'),
  ('vanier', 'fall-2026',   'Fall 2026',   '2026-08-24', '2026-12-10', null),
  ('vanier', 'winter-2027', 'Winter 2027', '2027-01-19', '2027-05-14', '2027-07-31');

insert into public.school_days (school, day, reason, follows_weekday) values
  ('dawson', '2027-03-15', 'Study break', null),
  ('dawson', '2027-03-16', 'Study break', null),
  ('dawson', '2027-03-17', 'Study break', null),
  ('dawson', '2027-03-18', 'Study break', null),
  ('dawson', '2027-03-19', 'Study break', null),
  ('dawson', '2027-03-25', 'Friday schedule', 5),
  ('dawson', '2027-03-26', 'Good Friday', null),
  ('dawson', '2027-03-29', 'Easter Monday', null),
  ('dawson', '2027-04-16', 'Study day', null),
  ('dawson', '2027-05-12', 'Language exit exams', null),
  ('vanier', '2027-03-08', 'Study break', null),
  ('vanier', '2027-03-09', 'Study break', null),
  ('vanier', '2027-03-10', 'Study break', null),
  ('vanier', '2027-03-11', 'Study break', null),
  ('vanier', '2027-03-12', 'Study break', null),
  ('vanier', '2027-03-25', 'Monday schedule', 1),
  ('vanier', '2027-03-26', 'Good Friday', null),
  ('vanier', '2027-03-29', 'Easter Monday', null),
  ('vanier', '2027-04-13', 'Pre-EUF exam day', null),
  ('vanier', '2027-05-12', 'Language exit exams', null);

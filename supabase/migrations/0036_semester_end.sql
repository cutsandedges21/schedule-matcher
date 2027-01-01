-- supabase/migrations/0036_semester_end.sql
--
-- Classes stop for everyone when the semester does, and last semester's never
-- come back. 0020 turned classes off between terms, but only for students of a
-- college in school_terms, and the same timetable started counting again on the
-- first day of the next term.
--
--   1. school_terms.show_from: from this day the app shows next term's classes,
--      before they start. The last day of registration.
--   2. A student without a college, or at one the app has no dates for, goes by
--      what every college in the table agrees on.
--   3. A timetable last saved before a term ended belongs to that term. After
--      it, those classes are neither busy nor free: nobody knows, until new
--      ones are saved.
--
-- Nothing is deleted. A student's own dates (class_term_settings) still win.
--
-- ADDING A TERM: fill in show_from too. Without it, new classes show on the
-- first day of class.

alter table public.school_terms
  add column show_from date,
  add constraint school_terms_show_from check (show_from is null or show_from <= first_day);

-- Dawson: "Registration ends", January 18. Vanier: the registration period is
-- January 8 to 15. Both from the colleges' 2026-2027 calendars, as in 0035.
update public.school_terms set show_from = '2027-01-18' where school = 'dawson' and term = 'winter-2027';
update public.school_terms set show_from = '2027-01-15' where school = 'vanier' and term = 'winter-2027';

-- A college's terms. Any other student gets the widest version of the terms
-- every college has: over once all of them are over, on once one is back.
create or replace function private.college_terms(p_school text)
returns table (first_day date, last_day date, break_until date)
language sql
stable
security definer
set search_path = public
as $$
  select t.first_day, t.last_day, t.break_until from public.school_terms t where t.school = p_school
  union all
  select min(t.first_day), max(t.last_day), min(t.break_until)
  from public.school_terms t
  where not exists (select 1 from public.school_terms o where o.school = p_school)
  group by t.term
  having count(*) = (select count(distinct a.school) from public.school_terms a);
$$;

-- A college's days off and swaps. Any other student: the days all are off.
create or replace function private.college_days(p_school text)
returns table (day date, follows_weekday smallint, reason text)
language sql
stable
security definer
set search_path = public
as $$
  select d.day, d.follows_weekday, d.reason from public.school_days d where d.school = p_school
  union all
  select d.day, null::smallint, case when count(distinct d.reason) = 1 then min(d.reason) else 'No classes' end
  from public.school_days d
  where d.follows_weekday is null
    and not exists (select 1 from public.school_terms o where o.school = p_school)
    and not exists (select 1 from public.school_days o where o.school = p_school)
  group by d.day
  having count(*) = (select count(distinct a.school) from public.school_terms a);
$$;

-- Whether somebody's saved classes are from a term that is over by that date.
-- replace_schedule writes every row again, so created_at is the last save.
create or replace function private.schedule_is_old(p_user uuid, p_date date)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    cross join lateral private.college_terms(p.school) t
    where p.id = p_user
      and t.last_day < p_date
      and (select (max(c.created_at) at time zone 'America/Toronto')::date from public.classes c where c.user_id = p_user) <= t.last_day
      and not exists (
        select 1 from public.class_term_settings s
        where s.user_id = p_user and p_date between s.first_day and s.last_day
      )
  );
$$;

revoke execute on function private.college_terms(text) from public, anon, authenticated;
revoke execute on function private.college_days(text) from public, anon, authenticated;
revoke execute on function private.schedule_is_old(uuid, date) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The readers. 0020's and 0023's functions, with only the class lookup changed.
-- `create or replace` keeps their grants.
-- ---------------------------------------------------------------------------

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
  terms as (
    select t.* from who cross join lateral private.college_terms(who.school) t
  ),
  listed as (
    select l.* from who cross join lateral private.college_days(who.school) l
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
          select 1 from terms t where dates.d between t.first_day and t.last_day
        ) then false
        else exists (
          select 1 from terms t
          where t.last_day < dates.d
            and (
              dates.d <= t.break_until
              or exists (
                select 1 from terms n where n.first_day > dates.d
              )
            )
        )
      end as out_of_term,
      sd.day is not null as listed,
      sd.follows_weekday,
      sd.reason as day_reason
    from dates
    cross join who
    left join listed sd on sd.day = dates.d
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
      and not private.schedule_is_old(p_user, v_local_start::date)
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
  v_first date := (p_from at time zone 'America/Toronto')::date;
  -- The end is not part of the range: midnight belongs to the day before.
  v_last date := ((p_to - interval '1 second') at time zone 'America/Toronto')::date;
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
            case
              -- Last term's classes say nothing about this one. They still
              -- count as known while every date asked about is a day off.
              when private.schedule_is_old(m.user_id, v_last) then not exists (
                select 1 from generate_series(v_first::timestamp, v_last::timestamp, interval '1 day') g
                where private.class_weekday(m.user_id, g::date) is not null
              )
              else exists (select 1 from public.classes c where c.user_id = m.user_id)
                or exists (select 1 from public.availability_preferences ap where ap.user_id = m.user_id)
            end,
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
            from public.classes c
            where c.user_id = m.user_id and not private.schedule_is_old(m.user_id, v_last)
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

create or replace function public.public_spaces()
returns table (
  id uuid,
  name text,
  description text,
  kind text,
  school text,
  member_count bigint,
  next_start timestamptz,
  free boolean,
  joined boolean
)
language sql
stable
security definer
set search_path = public
as $$
  with mine as (
    select exists (select 1 from public.classes c where c.user_id = auth.uid()) as has_classes
  ),
  listed as (
    select
      s.id, s.name, s.description, s.kind, s.school, s.created_at,
      (select count(*) from public.space_members m where m.space_id = s.id) as member_count,
      upcoming.starts_at as next_start,
      case when upcoming.starts_at is not null and mine.has_classes
          and (
            not private.schedule_is_old(auth.uid(), (upcoming.starts_at at time zone 'America/Toronto')::date)
            or private.class_weekday(auth.uid(), (upcoming.starts_at at time zone 'America/Toronto')::date) is null
          )
        then private.first_conflict(auth.uid(), upcoming.starts_at, upcoming.ends_at) is null
      end as free,
      exists (select 1 from public.space_members m where m.space_id = s.id and m.user_id = auth.uid()) as joined
    from public.spaces s
    cross join mine
    left join lateral (
      -- Weekly events step on their own wall clock, as in sync_my_reminders().
      select o.starts_at, o.starts_at + (e.ends_at - e.starts_at) as ends_at
      from public.space_events e
      cross join lateral (
        select
          ((e.starts_at at time zone e.timezone) + make_interval(weeks => n)) at time zone e.timezone as starts_at,
          ((e.starts_at at time zone e.timezone) + make_interval(weeks => n))::date as local_day
        from generate_series(0, case when e.repeat_weekly_until is null then 0 else 53 end) as n
      ) o
      where e.space_id = s.id
        and e.status = 'confirmed'
        and (e.repeat_weekly_until is null or o.local_day <= e.repeat_weekly_until)
        and o.starts_at > now()
      order by o.starts_at
      limit 1
    ) upcoming on true
    where s.visibility = 'public'
      and not private.space_is_held(s.id)
      and not exists (select 1 from public.space_bans b where b.space_id = s.id and b.user_id = auth.uid())
  )
  select id, name, description, kind, school, member_count, next_start, free, joined
  from listed
  order by joined, coalesce(free, false) desc, next_start nulls last, member_count desc, created_at desc
  limit 100;
$$;

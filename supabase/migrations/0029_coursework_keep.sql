-- supabase/migrations/0029_coursework_keep.sql
--
-- What a login brought from Omnivox stays, whatever is switched off: a switch
-- only hides. Before (0027), community events and the academic calendar were
-- thrown away while off, so showing them again took another login.
--
-- The same two functions as in 0027, without what threw things away. Who may
-- call them does not change.
--
-- Safe to run twice.

create or replace function public.replace_coursework(p_user uuid, p_items jsonb, p_schedule jsonb default null)
returns integer
language plpgsql
set search_path = public
as $$
declare
  v_count integer;
  v_school text;
begin
  -- Locked, so a disconnect that happens meanwhile waits, then clears what this
  -- writes, instead of being undone by it.
  perform 1 from public.coursework_sync where user_id = p_user and enabled for update;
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
    -- What is over stays, but for the college's calendar: Omnivox shows all of its year.
    and (c.due_at > now() or c.kind = 'calendar')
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

-- What to show. Nothing is deleted.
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
end;
$$;

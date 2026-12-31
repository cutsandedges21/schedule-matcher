-- supabase/migrations/0033_plans_without_space.sql
--
-- A plan no longer needs a space. One without is the same row in space_events
-- with no space_id: the student who made it and the friends they invited see
-- it, answer it and are reminded of it, and nobody else knows it is there.
-- Only its organizer changes or deletes it, and it goes when they do.
--
-- Everything that lives in a space (activity, tasks, polls, managers) still
-- asks for one, so nothing changes for the events that have it.

alter table public.space_events alter column space_id drop not null;

create index space_events_organizer_idx on public.space_events (organizer_id) where space_id is null;

-- ---------------------------------------------------------------------------
-- Who sees one
-- ---------------------------------------------------------------------------

create or replace function private.is_on_plan(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.space_events e
    where e.id = p_event_id
      and e.space_id is null
      and (
        e.organizer_id = auth.uid()
        or exists (select 1 from public.event_attendees a where a.event_id = e.id and a.user_id = auth.uid())
      )
  );
$$;

revoke execute on function private.is_on_plan(uuid) from public, anon;
grant execute on function private.is_on_plan(uuid) to authenticated, service_role;

create or replace function private.can_see_event(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select private.is_space_member(private.event_space_id(p_event_id)) or private.is_on_plan(p_event_id);
$$;

drop policy space_events_select on public.space_events;
create policy space_events_select on public.space_events
  for select to authenticated
  using (private.is_space_member(space_id) or (space_id is null and private.is_on_plan(id)));

-- Where an event opens in the app (eventPath in src/domain/events.ts).
create or replace function private.event_link(p_space_id uuid, p_event_id uuid)
returns text
language sql
immutable
as $$
  select case when p_space_id is null then '/plans/' || p_event_id else '/spaces/' || p_space_id || '/events/' || p_event_id end;
$$;

revoke execute on function private.event_link(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Making one
-- ---------------------------------------------------------------------------

create or replace function public.create_plan(
  p_title text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_timezone text,
  p_friend_ids uuid[],
  p_description text default null,
  p_location text default null,
  p_meeting_url text default null,
  p_repeat_weekly_until date default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_friends uuid[];
  v_friend uuid;
  v_event uuid;
  v_title text := btrim(p_title);
  v_zone text := coalesce(nullif(btrim(p_timezone), ''), 'America/Toronto');
  v_from text;
  v_when text;
  v_conflict text;
begin
  if v_uid is null then
    raise exception 'You need to be signed in.' using errcode = '28000';
  end if;

  select coalesce(array_agg(distinct f.id), '{}') into v_friends
  from unnest(p_friend_ids) as f(id)
  where f.id is not null and f.id <> v_uid;

  if cardinality(v_friends) = 0 then
    raise exception 'Pick at least one friend for this plan.';
  end if;
  -- As many as fit in a space, with yourself.
  if cardinality(v_friends) > 49 then
    raise exception 'A plan can have 50 people at most.';
  end if;
  if exists (select 1 from unnest(v_friends) as f(id) where not private.are_friends(v_uid, f.id)) then
    raise exception 'You can only make a plan with friends.';
  end if;
  -- An abuse bound: each one is a notification on every friend's phone.
  if (select count(*) from public.space_events
      where organizer_id = v_uid and space_id is null and created_at > now() - interval '1 day') >= 50 then
    raise exception 'That is a lot of plans for one day. Try again tomorrow.';
  end if;

  insert into public.space_events (
    space_id, title, description, location, meeting_url,
    starts_at, ends_at, timezone, repeat_weekly_until, organizer_id
  )
  values (
    null, v_title, nullif(btrim(p_description), ''), nullif(btrim(p_location), ''),
    nullif(btrim(p_meeting_url), ''), p_starts_at, p_ends_at, v_zone, p_repeat_weekly_until, v_uid
  )
  returning id into v_event;

  insert into public.event_attendees (event_id, user_id, response, responded_at)
  values (v_event, v_uid, 'going', now());
  insert into public.event_attendees (event_id, user_id)
  select v_event, f.id from unnest(v_friends) as f(id);

  select username into v_from from public.profiles where id = v_uid;
  v_when := private.format_event_time(p_starts_at, v_zone)
    || case when p_repeat_weekly_until is not null then ', weekly' else '' end;

  foreach v_friend in array v_friends loop
    v_conflict := private.first_conflict(v_friend, p_starts_at, p_ends_at, v_event);
    perform private.notify(
      v_friend, v_uid, null, 'event_invite',
      'Plan with @' || v_from || ': ' || v_title,
      v_when || case when v_conflict is not null then ' · Heads up: overlaps your ' || v_conflict else '' end,
      private.event_link(null, v_event),
      v_event, 'event_invite:' || v_event, true
    );
  end loop;

  return v_event;
end;
$$;

revoke execute on function public.create_plan(text, timestamptz, timestamptz, text, uuid[], text, text, text, date) from public, anon;
grant execute on function public.create_plan(text, timestamptz, timestamptz, text, uuid[], text, text, text, date) to authenticated;

-- ---------------------------------------------------------------------------
-- When the organizer goes
-- ---------------------------------------------------------------------------

-- In a space its managers carry on with an event. Here nobody could change or
-- delete it any more, so it goes too, and the others are told it is off.
create or replace function private.before_profile_deleted_plans()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Off it first: there is no telling somebody whose account is going.
  delete from public.event_attendees a using public.space_events e
  where e.id = a.event_id and a.user_id = old.id and e.organizer_id = old.id and e.space_id is null;
  delete from public.space_events where organizer_id = old.id and space_id is null;
  return old;
end;
$$;

create trigger profiles_before_delete_plans before delete on public.profiles
  for each row execute function private.before_profile_deleted_plans();

-- ---------------------------------------------------------------------------
-- The same notices and reminders, which used to need a space for their link
-- ---------------------------------------------------------------------------

create or replace function private.after_space_event_updated()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_attendee uuid;
  v_title text;
  v_body text;
begin
  if (new.title, new.starts_at, new.ends_at, new.timezone, new.location, new.meeting_url, new.status, new.repeat_weekly_until)
     is not distinct from
     (old.title, old.starts_at, old.ends_at, old.timezone, old.location, old.meeting_url, old.status, old.repeat_weekly_until) then
    return null;
  end if;

  if new.status = 'cancelled' and old.status <> 'cancelled' then
    v_title := 'Cancelled: ' || new.title;
    v_body := private.format_event_time(new.starts_at, new.timezone) || ' is off.';
    if new.space_id is not null then
      perform private.log_activity(new.space_id, v_actor, 'event.cancelled', 'event', new.id,
        'cancelled "' || new.title || '"');
    end if;
  else
    v_title := 'Updated: ' || new.title;
    v_body := private.format_event_time(new.starts_at, new.timezone)
      || case when new.location is not null then ' · ' || new.location else '' end;
    if new.space_id is not null then
      perform private.log_activity(new.space_id, v_actor, 'event.updated', 'event', new.id,
        'changed "' || new.title || '"');
    end if;
  end if;

  for v_attendee in
    select user_id from public.event_attendees where event_id = new.id and response <> 'declined'
  loop
    perform private.notify(v_attendee, v_actor, new.space_id, 'event_changed', v_title, v_body,
      private.event_link(new.space_id, new.id), new.id, 'event_changed:' || new.id, true);
  end loop;

  return null;
end;
$$;

create or replace function private.before_space_event_deleted()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_attendee uuid;
begin
  -- The whole space is going: its own deletion notice covers this.
  if old.space_id is not null and not exists (select 1 from public.spaces where id = old.space_id) then
    return old;
  end if;

  if old.status = 'confirmed' and old.ends_at > now() then
    for v_attendee in
      select user_id from public.event_attendees where event_id = old.id and response <> 'declined'
    loop
      perform private.notify(v_attendee, v_actor, old.space_id, 'event_changed',
        'Cancelled: ' || old.title,
        private.format_event_time(old.starts_at, old.timezone) || ' was removed from the calendar.',
        case when old.space_id is null then '/calendar' else '/spaces/' || old.space_id || '/calendar' end, old.id, 'event_changed:' || old.id, true);
    end loop;
  end if;

  if old.space_id is not null then
    perform private.log_activity(old.space_id, v_actor, 'event.deleted', 'event', old.id,
      'deleted "' || old.title || '"');
  end if;
  return old;
end;
$$;

-- 0021's function with one line changed: where the reminder of an event opens.
create or replace function private.sync_reminders_for(v_uid uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
begin
  -- Tasks assigned to me, not done, due within a day. Once per due date: if
  -- the deadline moves, the new one earns its own reminder.
  for r in
    select t.id, t.title, t.due_at, t.space_id, s.timezone
    from public.space_tasks t
    join public.task_assignees a on a.task_id = t.id and a.user_id = v_uid
    join public.spaces s on s.id = t.space_id
    where t.status <> 'done'
      and t.due_at > now()
      and t.due_at <= now() + interval '24 hours'
  loop
    perform private.notify(v_uid, null, r.space_id, 'task_due',
      'Due soon: ' || r.title,
      'Due ' || private.format_event_time(r.due_at, r.timezone),
      '/spaces/' || r.space_id || '/tasks?task=' || r.id, r.id,
      'task_due:' || r.id || ':' || extract(epoch from r.due_at)::bigint, false);
  end loop;

  -- Events I have not declined with an occurrence starting within a day.
  -- Weekly events are stepped on their own wall clock, so the reminder is for
  -- the real 15:00, not 15:00 shifted by a DST change.
  for r in
    select e.id, e.title, e.location, e.timezone, e.space_id, occurrence.starts_at
    from public.space_events e
    join public.event_attendees a on a.event_id = e.id and a.user_id = v_uid and a.response <> 'declined'
    cross join lateral (
      select
        ((e.starts_at at time zone e.timezone) + make_interval(weeks => n)) at time zone e.timezone as starts_at,
        ((e.starts_at at time zone e.timezone) + make_interval(weeks => n))::date as local_day
      from generate_series(0, case when e.repeat_weekly_until is null then 0 else 53 end) as n
    ) occurrence
    where e.status = 'confirmed'
      and e.starts_at <= now() + interval '24 hours'
      and (e.repeat_weekly_until is null or occurrence.local_day <= e.repeat_weekly_until)
      and occurrence.starts_at > now()
      and occurrence.starts_at <= now() + interval '24 hours'
  loop
    perform private.notify(v_uid, null, r.space_id, 'event_reminder',
      'Starting soon: ' || r.title,
      private.format_event_time(r.starts_at, r.timezone)
        || case when r.location is not null then ' · ' || r.location else '' end,
      private.event_link(r.space_id, r.id), r.id,
      'event_reminder:' || r.id || ':' || extract(epoch from r.starts_at)::bigint, false);
  end loop;

  -- Polls I asked or voted in whose deadline passed this week without anyone
  -- closing them: the result notice close_poll() would have sent.
  for r in
    select p.id, p.question, p.space_id
    from public.polls p
    where p.closed_at is null
      and p.deadline is not null
      and p.deadline <= now()
      and p.deadline > now() - interval '7 days'
      and exists (select 1 from public.space_members m where m.space_id = p.space_id and m.user_id = v_uid)
      and (
        p.created_by = v_uid
        or exists (select 1 from public.poll_votes v where v.poll_id = p.id and v.user_id = v_uid)
      )
  loop
    perform private.notify(v_uid, null, r.space_id, 'poll_closed',
      'Poll closed: ' || r.question,
      private.poll_outcome_text(r.id),
      '/spaces/' || r.space_id || '/polls/' || r.id, r.id, 'poll_closed:' || r.id, false);
  end loop;
end;
$$;

-- Somebody in no space at all can be on a plan now.
create or replace function public.sync_all_reminders()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid;
begin
  for v_user in
    select user_id from public.space_members
    union
    select a.user_id from public.event_attendees a
    join public.space_events e on e.id = a.event_id
    where e.space_id is null
  loop
    perform private.sync_reminders_for(v_user);
  end loop;
end;
$$;

revoke execute on function private.before_profile_deleted_plans() from public, anon, authenticated;
revoke execute on function private.sync_reminders_for(uuid) from public, anon, authenticated;
revoke execute on function public.sync_all_reminders() from public, anon, authenticated;
grant execute on function public.sync_all_reminders() to service_role;

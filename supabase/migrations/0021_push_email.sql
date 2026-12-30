-- supabase/migrations/0021_push_email.sql
--
-- Notifications leave the app. Until now an invite or a reminder waited for
-- the student to open Schedule Matcher, which is how a group stalls.
--
--   push_subscriptions          one row per browser or installed app
--   notification_preferences    + push, + email
--   notifications.sent_at       null until handed to the sender
--   claim_notifications()       what the sender reads: service role only
--   sync_all_reminders()        0019's reminders, for everyone at once
--
-- The sending is supabase/functions/deliver-notifications, called once a
-- minute by supabase/setup/notifications_cron.sql. That file is NOT a
-- migration: it holds a project URL and needs pg_cron and pg_net.
--
-- AT MOST ONCE. A row is stamped as it is claimed, so a crash mid-send loses
-- that push rather than repeating it. The notice is still in the app.

-- ---------------------------------------------------------------------------
-- Subscriptions
-- ---------------------------------------------------------------------------

create table public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  endpoint    text not null,
  p256dh      text not null,
  auth        text not null,
  created_at  timestamptz not null default now(),
  -- Our server POSTs to this address, and the browser supplies it. Only the
  -- real push services are accepted, or a forged row could aim the sender at
  -- any URL.
  constraint push_subscriptions_endpoint check (
    char_length(endpoint) <= 1000
    and endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/'
  ),
  constraint push_subscriptions_keys check (char_length(p256dh) between 1 and 200 and char_length(auth) between 1 and 100)
);

create unique index push_subscriptions_endpoint_key on public.push_subscriptions (endpoint);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

create policy push_subscriptions_select on public.push_subscriptions
  for select to authenticated using (user_id = auth.uid());

revoke insert, update, delete on public.push_subscriptions from anon, authenticated;

-- An endpoint belongs to a browser, not a person. When a second student signs
-- in on the same phone it moves to them, so the first one's notices stop
-- arriving there.
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'You need to be signed in.' using errcode = '28000';
  end if;

  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();

  -- Ten devices is plenty; the oldest go first.
  delete from public.push_subscriptions
  where id in (
    select id from public.push_subscriptions
    where user_id = auth.uid()
    order by created_at desc, id
    offset 10
  );
end;
$$;

create or replace function public.delete_push_subscription(p_endpoint text)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
$$;

revoke execute on function public.save_push_subscription(text, text, text) from public, anon;
revoke execute on function public.delete_push_subscription(text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;
grant execute on function public.delete_push_subscription(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Preferences and the outbox
-- ---------------------------------------------------------------------------

alter table public.notification_preferences add column push boolean not null default true;
alter table public.notification_preferences add column email boolean not null default true;

alter table public.notifications add column sent_at timestamptz;
-- Everything already in the inbox counts as sent. Without this the first run
-- would push every old notice to everyone.
update public.notifications set sent_at = now();
create index notifications_unsent_idx on public.notifications (created_at) where sent_at is null;

-- private.notify() refreshes a repeated notice by moving its created_at to
-- now, and a refreshed notice has to go out again.
create or replace function private.notification_refreshed()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.sent_at := null;
  return new;
end;
$$;

create trigger notifications_refreshed before update on public.notifications
  for each row when (new.created_at is distinct from old.created_at)
  execute function private.notification_refreshed();

-- Takes a batch of unsent notices and stamps them. Skipped: anything read or
-- dismissed already, and anything over a day old (the sender was down, and a
-- pile of stale pushes is worse than none).
--
-- Reminders wait for 8 AM to 10 PM on the student's clock. They are written a
-- day ahead, so waiting out a night never makes one late.
create or replace function public.claim_notifications(p_limit integer default 100)
returns table (
  id uuid,
  user_id uuid,
  kind text,
  title text,
  body text,
  link text,
  want_email boolean,
  email text,
  subscriptions jsonb
)
language sql
volatile
security definer
set search_path = public
as $$
  with due as (
    select n.id
    from public.notifications n
    join public.profiles p on p.id = n.user_id
    where n.sent_at is null
      and n.read_at is null
      and n.dismissed_at is null
      and n.created_at > now() - interval '1 day'
      and (
        n.kind not in ('task_due', 'event_reminder')
        or extract(hour from now() at time zone coalesce(p.timezone, 'America/Toronto')) between 8 and 21
      )
    order by n.created_at
    limit least(greatest(p_limit, 1), 500)
    for update of n skip locked
  ),
  claimed as (
    update public.notifications n set sent_at = now()
    from due where n.id = due.id
    returning n.*
  )
  select
    c.id, c.user_id, c.kind, c.title, c.body, c.link,
    coalesce(np.email, true),
    u.email::text,
    case when coalesce(np.push, true) then coalesce((
      select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
      from public.push_subscriptions s where s.user_id = c.user_id
    ), '[]'::jsonb) else '[]'::jsonb end
  from claimed c
  join auth.users u on u.id = c.user_id
  left join public.notification_preferences np on np.user_id = c.user_id;
$$;

-- ---------------------------------------------------------------------------
-- Reminders for everyone
-- ---------------------------------------------------------------------------

-- 0019's sync_my_reminders(), taking the student as an argument.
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
      '/spaces/' || r.space_id || '/events/' || r.id, r.id,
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

create or replace function public.sync_my_reminders()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'You need to be signed in.' using errcode = '28000';
  end if;
  perform private.sync_reminders_for(auth.uid());
end;
$$;

create or replace function public.sync_all_reminders()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid;
begin
  for v_user in select distinct user_id from public.space_members loop
    perform private.sync_reminders_for(v_user);
  end loop;
end;
$$;

-- claim_notifications() returns email addresses and push keys. Service role
-- only: Supabase grants EXECUTE on new functions to every role by default.
revoke execute on function private.sync_reminders_for(uuid) from public, anon, authenticated;
revoke execute on function public.claim_notifications(integer) from public, anon, authenticated;
revoke execute on function public.sync_all_reminders() from public, anon, authenticated;
grant execute on function public.claim_notifications(integer) to service_role;
grant execute on function public.sync_all_reminders() to service_role;

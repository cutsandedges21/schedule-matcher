-- supabase/migrations/0026_friend_notifications.sql
--
-- Friend requests start to notify. Spaces, plans, tasks and polls have written
-- notices since 0016; asking to be friends wrote none, so a request waited
-- until the other student happened to open the app.
--
--   friend_request     to the student who was asked
--   friend_accepted    to the student who was waiting, or whose invite link
--                      was opened (0014 makes friends without a request)
--
-- Both follow the "Invitations" switch and are never emailed (see EMAIL_KINDS
-- in supabase/functions/deliver-notifications/message.ts): anyone can send a
-- request, so an email would let a stranger write to your inbox.
--
-- A trigger rather than code in each caller, because the app writes
-- friendships straight from the browser and accept_invite() writes them too.
--
-- NO BUZZING ON REPEAT. Asking, cancelling and asking again, or opening the
-- same link after unfriending, brings the old notice back without sending it
-- again for a day.
--
-- Not here: requests already waiting when this runs stay silent. Sending a
-- buzz about something weeks old would only confuse.
--
-- Also lets in a second address Google uses for push, which Chrome's test
-- versions hand out. Without it those phones fail to switch on.
--
-- Safe to run twice.

-- ---------------------------------------------------------------------------
-- Two new kinds
-- ---------------------------------------------------------------------------

alter table public.notifications drop constraint if exists notifications_kind;
alter table public.notifications add constraint notifications_kind check (kind in (
  'space_invite', 'space_update',
  'task_assigned', 'task_due',
  'event_invite', 'event_changed', 'event_reminder',
  'poll_open', 'poll_closed',
  'friend_request', 'friend_accepted'
));

-- 0016's function with one line changed: the friend kinds follow "invites".
create or replace function private.notify(
  p_user uuid,
  p_actor uuid,
  p_space_id uuid,
  p_kind text,
  p_title text,
  p_body text,
  p_link text,
  p_entity_id uuid,
  p_dedupe_key text,
  p_refresh boolean default false
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_enabled boolean;
begin
  if p_user is null or p_user = p_actor then
    return;
  end if;

  select case
           when p_kind in ('space_invite', 'friend_request', 'friend_accepted') then invites
           when p_kind = 'space_update' then space_updates
           when p_kind = 'task_assigned' then tasks
           when p_kind in ('task_due', 'event_reminder') then deadlines
           when p_kind in ('event_invite', 'event_changed') then events
           when p_kind in ('poll_open', 'poll_closed') then polls
         end
    into v_enabled
  from public.notification_preferences
  where user_id = p_user;

  if v_enabled is false then
    return;
  end if;

  if p_dedupe_key is not null and p_refresh then
    insert into public.notifications (user_id, space_id, kind, title, body, link, entity_id, dedupe_key)
    values (p_user, p_space_id, p_kind, left(p_title, 200), left(p_body, 500), p_link, p_entity_id, p_dedupe_key)
    on conflict (user_id, dedupe_key) where dedupe_key is not null
    do update set
      space_id = excluded.space_id,
      kind = excluded.kind,
      title = excluded.title,
      body = excluded.body,
      link = excluded.link,
      entity_id = excluded.entity_id,
      read_at = null,
      dismissed_at = null,
      created_at = now();
  else
    insert into public.notifications (user_id, space_id, kind, title, body, link, entity_id, dedupe_key)
    values (p_user, p_space_id, p_kind, left(p_title, 200), left(p_body, 500), p_link, p_entity_id, p_dedupe_key)
    on conflict (user_id, dedupe_key) where dedupe_key is not null
    do nothing;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Friendships write them
-- ---------------------------------------------------------------------------

create or replace function private.notify_friend(
  p_user uuid, p_from uuid, p_kind text, p_title text, p_body text, p_link text, p_entity_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key text := p_kind || ':' || p_from;
begin
  -- created_at stays, so 0021 does not send it a second time.
  update public.notifications
  set read_at = null, dismissed_at = null, entity_id = p_entity_id
  where user_id = p_user and dedupe_key = v_key and created_at > now() - interval '1 day';

  if not found then
    perform private.notify(p_user, p_from, null, p_kind, p_title, p_body, p_link, p_entity_id, v_key, true);
  end if;
end;
$$;

create or replace function private.friendship_changed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_from  public.profiles;
  v_to    uuid;
begin
  -- Withdrawn or declined: there is nothing left to answer.
  if tg_op = 'DELETE' then
    if old.status = 'pending' then
      update public.notifications
      set read_at = coalesce(read_at, now()), dismissed_at = coalesce(dismissed_at, now())
      where user_id = old.addressee_id and dedupe_key = 'friend_request:' || old.requester_id;
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' and old.status = new.status then
    return new;
  end if;

  -- 0013 makes everyone friends with the official account on their first day.
  if exists (select 1 from public.profiles where id in (new.requester_id, new.addressee_id) and pinned) then
    return new;
  end if;

  if new.status = 'pending' then
    select * into v_from from public.profiles where id = new.requester_id;
    perform private.notify_friend(new.addressee_id, v_from.id, 'friend_request',
      '@' || v_from.username || ' wants to be friends', v_from.display_name, '/friends', new.id);
    return new;
  end if;

  update public.notifications set read_at = coalesce(read_at, now())
  where (user_id = new.addressee_id and dedupe_key = 'friend_request:' || new.requester_id)
     or (user_id = new.requester_id and dedupe_key = 'friend_request:' || new.addressee_id);

  -- Whoever just tapped knows. The other one hears.
  v_to := case when auth.uid() = new.requester_id then new.addressee_id else new.requester_id end;
  select * into v_from from public.profiles
  where id = case when v_to = new.requester_id then new.addressee_id else new.requester_id end;
  perform private.notify_friend(v_to, v_from.id, 'friend_accepted',
    'You and @' || v_from.username || ' are now friends', 'See when you’re both free.',
    '/compare/' || v_from.username, new.id);
  return new;
end;
$$;

drop trigger if exists friendships_notify on public.friendships;
create trigger friendships_notify after insert or update or delete on public.friendships
  for each row execute function private.friendship_changed();

revoke execute on function private.notify(uuid, uuid, uuid, text, text, text, text, uuid, text, boolean)
  from public, anon, authenticated;
revoke execute on function private.notify_friend(uuid, uuid, text, text, text, text, uuid)
  from public, anon, authenticated;
revoke execute on function private.friendship_changed() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- One more push address
-- ---------------------------------------------------------------------------

-- 0021's list plus jmt17.google.com. Still only real push services: our server
-- POSTs to whatever is stored here.
alter table public.push_subscriptions drop constraint if exists push_subscriptions_endpoint;
alter table public.push_subscriptions add constraint push_subscriptions_endpoint check (
  char_length(endpoint) <= 1000
  and endpoint ~ '^https://(fcm\.googleapis\.com|jmt17\.google\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/'
);

-- supabase/migrations/0023_public_spaces.sql
--
-- Public spaces: listed for every student, joined with one tap. Every space
-- made before this stays private, and so does every new one until its owner
-- says otherwise.
--
--   spaces.visibility       'private' or 'public', changed by the owner only
--   spaces.school           which college a public space is for. A label to
--                           filter by, not a lock: anyone can join either
--   space_bans              whoever was removed. They need an admin to get back
--   space_reports           what students flagged. Read in the SQL Editor
--
-- WHAT ONE TAP MUST NOT GIVE AWAY. Sign-in is any Google account and nobody
-- checks the college, so a public space has to be safe with a stranger in it:
--
--   1. From outside you see a name, a topic, a head count and when they next
--      meet. Never who is in it, and never where. public_spaces() is the only
--      way to look, and spaces_select has not moved.
--   2. Your schedule is hidden in a public space until you turn it on, and
--      class names cannot be turned on at all. Making a space public hides
--      everyone's again: they agreed to share with the people who were there.
--   3. Three students reporting a space takes it off the list, with nobody
--      awake to do it.

alter table public.spaces add column visibility text not null default 'private';
-- Null: either college. The same format as profiles.school (0006), so another
-- college never needs a migration.
alter table public.spaces add column school text;
alter table public.spaces add constraint spaces_visibility check (visibility in ('private', 'public'));
alter table public.spaces add constraint spaces_school_format check (school is null or school ~ '^[a-z0-9-]{2,32}$');

create index spaces_public_idx on public.spaces (created_at desc) where visibility = 'public';

-- 0016 grants update column by column, so neither of these can be written
-- directly. set_space_visibility() is the way in.

create table public.space_bans (
  space_id    uuid not null references public.spaces(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (space_id, user_id)
);

create table public.space_reports (
  id           uuid primary key default gen_random_uuid(),
  -- The name and the owner are copied, because deleting the space is the first
  -- thing somebody who was reported would do.
  space_id     uuid references public.spaces(id) on delete set null,
  space_name   text not null,
  owner_id     uuid references auth.users(id) on delete set null,
  reporter_id  uuid references auth.users(id) on delete set null,
  reason       text,
  created_at   timestamptz not null default now(),
  -- Set by hand once you have looked. See "Public spaces" in the README.
  resolved_at  timestamptz,
  constraint space_reports_reason_length check (reason is null or char_length(reason) <= 500)
);

-- One open report per student, so three reports means three people.
create unique index space_reports_once on public.space_reports (space_id, reporter_id) where resolved_at is null;
create index space_reports_open_idx on public.space_reports (created_at desc) where resolved_at is null;

-- No policies: only the functions below touch these two.
alter table public.space_bans    enable row level security;
alter table public.space_reports enable row level security;
revoke all on public.space_bans    from anon, authenticated;
revoke all on public.space_reports from anon, authenticated;

create or replace function private.space_is_held(p_space_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select count(*) >= 3 from public.space_reports where space_id = p_space_id and resolved_at is null;
$$;

revoke execute on function private.space_is_held(uuid) from public, anon, authenticated;

-- Rule 2 above, for the class names: the app does not offer it, and this
-- refuses it.
create or replace function private.check_share_level()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.share_level = 'details'
     and exists (select 1 from public.spaces where id = new.space_id and visibility = 'public') then
    raise exception 'Class names stay hidden in a public space.';
  end if;
  return new;
end;
$$;

create trigger space_members_share_level before insert or update of share_level on public.space_members
  for each row execute function private.check_share_level();

-- ---------------------------------------------------------------------------
-- Going public, and back
-- ---------------------------------------------------------------------------

create or replace function public.set_space_visibility(
  p_space_id uuid,
  p_visibility text,
  p_school text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_space public.spaces;
  v_member uuid;
begin
  perform private.require_space_role(p_space_id, 'owner');
  if p_visibility is null or p_visibility not in ('private', 'public') then
    raise exception 'A space is either private or public.';
  end if;

  select * into v_space from public.spaces where id = p_space_id for update;

  if p_visibility = v_space.visibility then
    if p_visibility = 'public' then
      update public.spaces set school = nullif(btrim(p_school), '') where id = p_space_id;
    end if;
    return;
  end if;

  if p_visibility = 'public' then
    -- MAX_PUBLIC_SPACES in src/domain/spaces.ts.
    if (
      select count(*) from public.space_members m
      join public.spaces s on s.id = m.space_id
      where m.user_id = v_uid and m.role = 'owner' and s.visibility = 'public'
    ) >= 5 then
      raise exception 'You already run 5 public spaces, the most allowed.';
    end if;

    update public.space_members set share_level = 'hidden' where space_id = p_space_id;
    update public.spaces set visibility = 'public', school = nullif(btrim(p_school), '') where id = p_space_id;
  else
    update public.spaces set visibility = 'private' where id = p_space_id;
  end if;

  perform private.log_activity(p_space_id, v_uid, 'space.visibility', 'space', p_space_id,
    'made the space ' || p_visibility);

  for v_member in select user_id from public.space_members where space_id = p_space_id loop
    perform private.notify(v_member, v_uid, p_space_id, 'space_update',
      '"' || v_space.name || '" is now ' || p_visibility,
      case when p_visibility = 'public'
        then 'Anyone can find it and join. Your schedule is hidden there until you turn it on.'
        else 'Only people who are invited can join now.' end,
      '/spaces/' || p_space_id || '/settings', p_space_id, 'visibility:' || p_space_id, true);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Finding one and joining it
-- ---------------------------------------------------------------------------

-- security definer, because spaces_select only shows a space to its members.
-- What it returns is everything an outsider gets to know.
--
-- `free` is the reason to look: whether the caller could make the next meetup,
-- by the same check an event invite uses. Null when nothing is planned, or when
-- they have no classes saved to go by.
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

create or replace function public.join_public_space(p_space_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_visibility text;
begin
  if v_uid is null then
    raise exception 'You need to be signed in.' using errcode = '28000';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'Finish setting up your profile first.' using errcode = '42501';
  end if;

  -- Locked, so a space turning private and a student joining it cannot cross.
  select visibility into v_visibility from public.spaces where id = p_space_id for update;

  -- One message for private, reported and never existed: which of them it is
  -- would already say too much.
  if v_visibility is distinct from 'public' or private.space_is_held(p_space_id) then
    raise exception 'That space is not open to join any more.';
  end if;

  perform private.add_space_member(p_space_id, v_uid, 'joined');
  delete from public.space_invitations where space_id = p_space_id and invitee_id = v_uid;
  return p_space_id;
end;
$$;

-- For anyone who can see it: on the list, or inside.
create or replace function public.report_space(p_space_id uuid, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_space public.spaces;
  v_operator uuid;
begin
  if v_uid is null then
    raise exception 'You need to be signed in.' using errcode = '28000';
  end if;

  select * into v_space from public.spaces where id = p_space_id;
  if v_space.id is null or (v_space.visibility <> 'public' and not private.is_space_member(p_space_id)) then
    raise exception 'That space no longer exists.';
  end if;

  insert into public.space_reports (space_id, space_name, owner_id, reporter_id, reason)
  values (
    p_space_id,
    v_space.name,
    (select user_id from public.space_members where space_id = p_space_id and role = 'owner'),
    v_uid,
    nullif(left(btrim(p_reason), 500), '')
  )
  on conflict (space_id, reporter_id) where resolved_at is null
  do update set reason = coalesce(excluded.reason, public.space_reports.reason);

  -- The official account (0015) hears about it like any other notice.
  for v_operator in select id from public.profiles where pinned loop
    perform private.notify(v_operator, null, null, 'space_update',
      'Reported: "' || v_space.name || '"',
      coalesce(nullif(btrim(p_reason), ''), 'No reason given.'),
      '/spaces?show=public', p_space_id, 'report:' || p_space_id, true);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- What 0016 did, with public spaces in mind
-- ---------------------------------------------------------------------------

-- Three changes: a removed student is turned away, whichever door they try;
-- joining a public space starts with your schedule hidden, invite link or not;
-- and its owner hears about each new face, because nobody approved them.
create or replace function private.add_space_member(p_space_id uuid, p_user_id uuid, p_summary text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_space public.spaces;
  v_count integer;
begin
  select * into v_space from public.spaces where id = p_space_id for update;
  if not found then
    raise exception 'That space no longer exists.';
  end if;

  if exists (select 1 from public.space_members where space_id = p_space_id and user_id = p_user_id) then
    return;
  end if;

  if exists (select 1 from public.space_bans where space_id = p_space_id and user_id = p_user_id) then
    raise exception 'You were removed from this space. Only an admin can invite you back.' using errcode = '42501';
  end if;

  select count(*) into v_count from public.space_members where space_id = p_space_id;
  -- MAX_SPACE_MEMBERS in src/domain/spaces.ts. An abuse bound, not a price
  -- point; see design doc §2.
  if v_count >= 50 then
    raise exception 'This space is full (50 members).';
  end if;

  -- MAX_SPACES_PER_STUDENT in src/domain/spaces.ts.
  if (select count(*) from public.space_members where user_id = p_user_id) >= 100 then
    raise exception 'You are already in 100 spaces, the most allowed.';
  end if;

  insert into public.space_members (space_id, user_id, role, share_level)
  values (p_space_id, p_user_id, 'member', case when v_space.visibility = 'public' then 'hidden' else 'busy' end);
  perform private.log_activity(p_space_id, p_user_id, 'member.joined', 'profile', p_user_id, p_summary);

  if v_space.visibility = 'public' then
    -- One notice that moves back to the top, not one per person.
    perform private.notify(
      (select user_id from public.space_members where space_id = p_space_id and role = 'owner'),
      p_user_id, p_space_id, 'space_update',
      '@' || (select username from public.profiles where id = p_user_id) || ' joined "' || v_space.name || '"',
      null, '/spaces/' || p_space_id || '/members', p_space_id, 'joined:' || p_space_id, true);
  end if;
end;
$$;

-- Adds the ban.
create or replace function public.remove_space_member(p_space_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_role text := private.require_space_role(p_space_id, 'admin');
  v_target_role text;
  v_target_name text;
  v_space_name text;
begin
  if p_user_id = v_uid then
    raise exception 'Use "Leave space" to remove yourself.';
  end if;

  select role into v_target_role from public.space_members
  where space_id = p_space_id and user_id = p_user_id;

  if v_target_role is null then
    raise exception 'That student is not a member of this space.';
  end if;
  -- An admin may remove plain members only; the owner may remove anyone else.
  if v_role = 'admin' and v_target_role <> 'member' then
    raise exception 'Only the owner can remove an admin.' using errcode = '42501';
  end if;

  delete from public.space_members where space_id = p_space_id and user_id = p_user_id;
  insert into public.space_bans (space_id, user_id) values (p_space_id, p_user_id) on conflict do nothing;

  select username into v_target_name from public.profiles where id = p_user_id;
  select name into v_space_name from public.spaces where id = p_space_id;

  perform private.log_activity(p_space_id, v_uid, 'member.removed', 'profile', p_user_id,
    'removed @' || coalesce(v_target_name, 'a member'));
  perform private.notify(p_user_id, v_uid, null, 'space_update',
    'Removed from "' || v_space_name || '"',
    'You no longer have access to this space.',
    '/spaces', null, null);
end;
$$;

-- An admin's invitation lifts the ban. A plain member's cannot.
create or replace function public.invite_to_space(p_space_id uuid, p_username text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_role text := private.require_space_role(p_space_id, 'member');
  v_target uuid;
  v_target_name text := lower(btrim(coalesce(p_username, '')));
  v_space_name text;
  v_inviter text;
  v_id uuid;
begin
  if v_role = 'member'
     and not (select members_can_invite from public.spaces where id = p_space_id) then
    raise exception 'Only the owner and admins can invite people to this space.' using errcode = '42501';
  end if;

  v_target_name := ltrim(v_target_name, '@');
  select id into v_target from public.profiles where username = v_target_name;
  if v_target is null then
    raise exception 'No student with the username @%.', v_target_name;
  end if;
  if exists (select 1 from public.space_members where space_id = p_space_id and user_id = v_target) then
    raise exception '@% is already a member.', v_target_name;
  end if;
  if (select count(*) from public.space_invitations where space_id = p_space_id) >= 50 then
    raise exception 'This space has 50 pending invitations. Wait for some answers first.';
  end if;

  if v_role = 'member' and exists (select 1 from public.space_bans where space_id = p_space_id and user_id = v_target) then
    raise exception '@% was removed from this space. Only an admin can invite them back.', v_target_name using errcode = '42501';
  end if;
  delete from public.space_bans where space_id = p_space_id and user_id = v_target;

  insert into public.space_invitations (space_id, invitee_id, invited_by)
  values (p_space_id, v_target, v_uid)
  on conflict (space_id, invitee_id) do update set invited_by = excluded.invited_by
  returning id into v_id;

  select name into v_space_name from public.spaces where id = p_space_id;
  select username into v_inviter from public.profiles where id = v_uid;

  perform private.notify(v_target, v_uid, p_space_id, 'space_invite',
    'Invitation to "' || v_space_name || '"',
    '@' || coalesce(v_inviter, 'someone') || ' invited you to join.',
    '/spaces', p_space_id, 'space_invite:' || p_space_id, true);
  perform private.log_activity(p_space_id, v_uid, 'member.invited', 'profile', v_target,
    'invited @' || v_target_name);

  return v_id;
end;
$$;

-- Adds visibility, so the invite page can say what a new member shares.
create or replace function public.preview_space_invite(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_invite public.space_invites;
  v_space public.spaces;
  v_count integer;
  v_status text;
begin
  if auth.uid() is null then
    raise exception 'You need to be signed in.' using errcode = '28000';
  end if;

  select * into v_invite from public.space_invites where code = p_code;
  if not found then
    return jsonb_build_object('status', 'invalid');
  end if;

  select * into v_space from public.spaces where id = v_invite.space_id;
  select count(*) into v_count from public.space_members where space_id = v_space.id;

  v_status := case
    when exists (
      select 1 from public.space_members where space_id = v_space.id and user_id = auth.uid()
    ) then 'member'
    when v_invite.revoked_at is not null then 'revoked'
    when v_invite.expires_at is not null and v_invite.expires_at <= now() then 'expired'
    when v_invite.max_uses is not null and v_invite.use_count >= v_invite.max_uses then 'used_up'
    when v_count >= 50 then 'full'
    else 'valid'
  end;

  if v_status in ('valid', 'member') then
    return jsonb_build_object(
      'status', v_status,
      'space_id', v_space.id,
      'name', v_space.name,
      'kind', v_space.kind,
      'description', v_space.description,
      'member_count', v_count,
      'visibility', v_space.visibility
    );
  end if;

  return jsonb_build_object('status', v_status);
end;
$$;

-- Adds visibility and school. A new return type means dropping it first.
drop function public.my_spaces();
create function public.my_spaces()
returns table (
  id uuid,
  name text,
  description text,
  kind text,
  timezone text,
  members_can_invite boolean,
  visibility text,
  school text,
  created_at timestamptz,
  updated_at timestamptz,
  role text,
  share_level text,
  pinned boolean,
  joined_at timestamptz,
  member_count bigint
)
language sql
stable
security invoker
set search_path = public
as $$
  select s.id, s.name, s.description, s.kind, s.timezone, s.members_can_invite, s.visibility, s.school,
         s.created_at, s.updated_at,
         m.role, m.share_level, m.pinned, m.joined_at,
         (select count(*) from public.space_members c where c.space_id = s.id)
  from public.space_members m
  join public.spaces s on s.id = m.space_id
  where m.user_id = auth.uid()
  order by m.pinned desc, s.updated_at desc;
$$;

revoke execute on function public.my_spaces() from public, anon;
revoke execute on function public.set_space_visibility(uuid, text, text) from public, anon;
revoke execute on function public.public_spaces() from public, anon;
revoke execute on function public.join_public_space(uuid) from public, anon;
revoke execute on function public.report_space(uuid, text) from public, anon;
grant execute on function public.my_spaces() to authenticated;
grant execute on function public.set_space_visibility(uuid, text, text) to authenticated;
grant execute on function public.public_spaces() to authenticated;
grant execute on function public.join_public_space(uuid) to authenticated;
grant execute on function public.report_space(uuid, text) to authenticated;

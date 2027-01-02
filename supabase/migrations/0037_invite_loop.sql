-- supabase/migrations/0037_invite_loop.sql
--
-- Any member can share a space, and whoever opens the link sees what it is
-- before signing in with Google.
--
-- Same signatures as before, so every grant from 0016 stays as it is.

-- ---------------------------------------------------------------------------
-- The preview opens signed out
-- ---------------------------------------------------------------------------

-- The code is 22 random characters, so only someone who was sent the link can
-- ask. Signed out they get the name, the kind and how many are in it. Not the
-- description, which may say where the group meets, and never who is in it.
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
      'description', case when auth.uid() is not null then v_space.description end,
      'member_count', v_count,
      'visibility', v_space.visibility
    );
  end if;

  return jsonb_build_object('status', v_status);
end;
$$;

grant execute on function public.preview_space_invite(text) to anon;

-- ---------------------------------------------------------------------------
-- A link for every member
-- ---------------------------------------------------------------------------

-- Each member shares a link of their own, so the limit of 20 is per person now.
-- Shared by the whole space, the twenty-first member could not have invited anyone.
create or replace function public.create_space_invite(
  p_space_id uuid,
  p_expires_in_hours integer default 168,
  p_max_uses integer default null
)
returns public.space_invites
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text := private.require_space_role(p_space_id, 'member');
  v_row public.space_invites;
begin
  if v_role = 'member'
     and not (select members_can_invite from public.spaces where id = p_space_id) then
    raise exception 'Only the owner and admins can invite people to this space.' using errcode = '42501';
  end if;
  if p_expires_in_hours is not null and (p_expires_in_hours < 1 or p_expires_in_hours > 24 * 90) then
    raise exception 'A link can last between 1 hour and 90 days.';
  end if;
  if p_max_uses is not null and (p_max_uses < 1 or p_max_uses > 500) then
    raise exception 'A link can allow between 1 and 500 uses.';
  end if;
  if (
    select count(*) from public.space_invites
    where space_id = p_space_id
      and created_by = auth.uid()
      and revoked_at is null
      and (expires_at is null or expires_at > now())
  ) >= 20 then
    raise exception 'You already have 20 active links here. Turn one off first.';
  end if;

  insert into public.space_invites (space_id, created_by, expires_at, max_uses)
  values (
    p_space_id,
    auth.uid(),
    case when p_expires_in_hours is null then null else now() + make_interval(hours => p_expires_in_hours) end,
    p_max_uses
  )
  returning * into v_row;

  return v_row;
end;
$$;

-- 0020 turned this on for new spaces only. In older ones "off" is nearly always
-- the old default and not an answer: changing it in Settings leaves an entry in
-- the space's activity, so a space with no such entry was never asked. Those that
-- have one keep what they chose.
--
-- Without the triggers, which would put every space at the top of its members'
-- lists and write "updated the space settings" in its history.
alter table public.spaces disable trigger spaces_touch_updated_at;
alter table public.spaces disable trigger spaces_after_update;

update public.spaces s set members_can_invite = true
where not s.members_can_invite
  and not exists (
    select 1 from public.space_activity a
    where a.space_id = s.id and a.verb in ('space.updated', 'space.renamed')
  );

alter table public.spaces enable trigger spaces_touch_updated_at;
alter table public.spaces enable trigger spaces_after_update;

-- supabase/migrations/0030_coursework_reconnect.sql
--
-- The way back after "Remove my Omnivox data". That switched the student off,
-- and only the owner's script could switch them on again.
--
-- Now they do it themselves, by agreeing to connect. Only someone who was given
-- this before has a coursework_sync row, so for everyone else it stays locked.
--
-- Safe to run twice.

create or replace function public.connect_coursework()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'You are not signed in.' using errcode = '28000';
  end if;
  -- As new. Someone who is already on keeps everything as it is.
  update public.coursework_sync
  set enabled = true, status = 'ok', last_ok_at = null, last_try_at = null
  where user_id = auth.uid() and not enabled;
  if not found and not exists (select 1 from public.coursework_sync where user_id = auth.uid()) then
    raise exception 'coursework_not_enabled';
  end if;
end;
$$;

revoke execute on function public.connect_coursework() from public, anon;
grant execute on function public.connect_coursework() to authenticated;

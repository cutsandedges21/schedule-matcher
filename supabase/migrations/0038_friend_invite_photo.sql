-- supabase/migrations/0038_friend_invite_photo.sql
--
-- A student's own invite link shows their photo before whoever opens it signs in.
--
-- It answers with the photo's address and nothing else, and only for a photo
-- the student added in the app (0025: our bucket, their own folder). The
-- Google picture from sign-up is never shown anywhere, and is not given here.
-- No such student and no photo are the same answer, so this does not say which
-- usernames exist. Privacy clause 7.3 says what the link shows: change both.

create function public.friend_invite_photo(p_username text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select avatar_url from public.profiles
  where username = p_username
    and avatar_url like '%/storage/v1/object/public/avatars/' || id || '/%';
$$;

revoke execute on function public.friend_invite_photo(text) from public;
grant execute on function public.friend_invite_photo(text) to anon, authenticated;

-- supabase/migrations/0025_avatars.sql
--
-- Profile photos. Until now a face in the app was two letters on a colour.
--
--   storage bucket `avatars`   <student's id>/<random id>.jpg
--   profiles.avatar_url        already there since 0001; now holds the address
--                              of the student's current photo
--
-- The app crops a photo to a square and re-encodes it on the phone, so what
-- arrives is a small JPEG with no location in it. The limits below are for
-- anyone who skips the app and calls the API by hand.
--
-- WHO CAN SEE ONE. The bucket is public: whoever has a photo's address can open
-- it, and the address holds a random id nobody can guess. The app hands the
-- address out with the profile, which every signed-in student can read (0002).
-- Listing is another matter: a student can list their own folder and nothing
-- else, so nobody can walk through the bucket.
--
-- There is no update policy. A new photo is always a new file, because browsers
-- and Supabase's own cache would go on showing the old one at the same address.
--
-- Delete files through the app or the Storage page, never with SQL: deleting
-- the row leaves the file itself behind.
--
-- Safe to run twice.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 204800, array['image/jpeg'])
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Storage asks this before listing, and before deleting too: a file the student
-- cannot see is a file they cannot delete.
drop policy if exists avatars_select_own on storage.objects;
create policy avatars_select_own on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists avatars_insert_own on storage.objects;
create policy avatars_insert_own on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists avatars_delete_own on storage.objects;
create policy avatars_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

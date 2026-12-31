-- supabase/migrations/0031_space_files.sql
--
-- Files in a space, next to its saved links. 0019 left them out on purpose: a
-- Drive link covers most of it. Group projects need the file itself.
--
--   storage bucket `space-files`   <space id>/<random id>.<type>
--   space_resources                one row per link OR per file
--
-- WHO CAN OPEN ONE. The bucket is private. Members of the space can open its
-- files, and whoever uploaded one can always see and delete their own, even
-- after leaving. The app hands out addresses that stop working after an hour.
--
-- HOW MUCH FITS. 10 MB a file, about 50 MB a space, 100 MB a student and 800 MB
-- for everyone together. The free plan holds 1 GB for the whole organization
-- and a project that goes over it stops serving files, profile photos included.
-- The size is checked before each upload, so one last file can go over.
--
-- WHAT FITS. Documents, slides, sheets, photos and plain text. No programs, no
-- archives, no web pages. The same list is in src/domain/spaceFiles.ts, and
-- supabase/tests/db/space_files.test.ts fails when the two differ.
--
-- Nobody can change a stored file: a new version is a new file.
--
-- Delete files through the app or the Storage page, never with SQL: deleting
-- the row leaves the file itself behind.
--
-- Safe to run twice.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('space-files', 'space-files', false, 10485760, array[
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.oasis.opendocument.text',
  'application/vnd.oasis.opendocument.presentation',
  'application/vnd.oasis.opendocument.spreadsheet',
  'application/vnd.apple.pages',
  'application/vnd.apple.keynote',
  'application/vnd.apple.numbers',
  'application/rtf',
  'text/plain',
  'text/csv',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic'
])
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ---------------------------------------------------------------------------
-- The row next to the file
-- ---------------------------------------------------------------------------

alter table public.space_resources
  add column if not exists file_path text,
  add column if not exists file_name text,
  add column if not exists file_size integer,
  alter column url drop not null;

alter table public.space_resources drop constraint if exists space_resources_link_or_file;
alter table public.space_resources add constraint space_resources_link_or_file check (
  (url is not null and file_path is null and file_name is null and file_size is null)
  or (url is null and file_path is not null and file_name is not null and file_size is not null)
);

-- The name is what a download is saved as, so it has to end like the file does.
-- The coalesce is for a name without an ending: a check that is null passes.
alter table public.space_resources drop constraint if exists space_resources_file_name;
alter table public.space_resources add constraint space_resources_file_name check (
  file_name is null or (
    char_length(file_name) <= 200
    and file_name !~ '[/\\[:cntrl:]]'
    and coalesce(lower(substring(file_name from '\.([^.]+)$')) = substring(file_path from '\.([^.]+)$'), false)
  )
);

create unique index if not exists space_resources_file_path_key
  on public.space_resources (file_path) where file_path is not null;

-- ---------------------------------------------------------------------------
-- Helpers for the policies
-- ---------------------------------------------------------------------------

/* Null for every address the app would not make, so nothing else gets in. */
create or replace function private.space_of_file(p_name text)
returns uuid
language sql
immutable
set search_path = public
as $$
  select case
    when p_name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(pdf|docx?|pptx?|xlsx?|odt|odp|ods|pages|key|numbers|rtf|txt|csv|jpe?g|png|webp|gif|heic)$'
    then split_part(p_name, '/', 1)::uuid
  end;
$$;

create or replace function private.space_files_fit(p_space_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(size) filter (where space = p_space_id), 0) < 52428800
     and coalesce(sum(size) filter (where owner_id = auth.uid()::text), 0) < 104857600
     and coalesce(sum(size), 0) < 838860800
  from (
    select private.space_of_file(name) as space, owner_id, coalesce((metadata ->> 'size')::bigint, 0) as size
    from storage.objects
    where bucket_id = 'space-files'
  ) files;
$$;

revoke execute on function private.space_of_file(text) from public, anon;
revoke execute on function private.space_files_fit(uuid) from public, anon;
grant execute on function private.space_of_file(text) to authenticated, service_role;
grant execute on function private.space_files_fit(uuid) to authenticated, service_role;

-- Storage asks the select policy before deleting too: a file the student cannot
-- see is a file they cannot delete.
drop policy if exists space_files_select on storage.objects;
create policy space_files_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'space-files'
    and (private.is_space_member(private.space_of_file(name)) or owner_id = auth.uid()::text)
  );

drop policy if exists space_files_insert on storage.objects;
create policy space_files_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'space-files'
    and private.is_space_member(private.space_of_file(name))
    and private.space_files_fit(private.space_of_file(name))
  );

drop policy if exists space_files_delete on storage.objects;
create policy space_files_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'space-files'
    and (private.is_space_manager(private.space_of_file(name)) or owner_id = auth.uid()::text)
  );

-- ---------------------------------------------------------------------------
-- Saving the row
-- ---------------------------------------------------------------------------

create or replace function private.before_resource_inserted()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_size integer;
begin
  if (select count(*) from public.space_resources where space_id = new.space_id) >= 500 then
    raise exception 'This space has 500 saved links and files, the most allowed. Remove some first.';
  end if;

  -- The file has to be there, in this space, and put there by the same student.
  if new.file_path is not null then
    select coalesce((metadata ->> 'size')::integer, new.file_size) into v_size
    from storage.objects
    where bucket_id = 'space-files'
      and name = new.file_path
      and private.space_of_file(name) = new.space_id
      and owner_id = new.created_by::text;
    if not found then
      raise exception 'That file did not arrive. Try again.';
    end if;
    new.file_size := v_size;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Deleting an account
-- ---------------------------------------------------------------------------

/*
 * What has to go with the student who asks: everything they uploaded, also in
 * spaces they left, and everything in the spaces that end with them. The app
 * deletes these before the account.
 */
create or replace function public.my_space_files()
returns setof text
language sql
stable
security definer
set search_path = public
as $$
  select o.name
  from storage.objects o
  where o.bucket_id = 'space-files'
    and (
      o.owner_id = auth.uid()::text
      or private.space_of_file(o.name) in (
        select space_id from public.space_members
        group by space_id
        having count(*) = 1 and bool_and(user_id = auth.uid())
      )
    );
$$;

revoke execute on function public.my_space_files() from public, anon;
grant execute on function public.my_space_files() to authenticated;

create or replace function private.before_profile_deleted_files()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.space_resources where created_by = old.id and file_path is not null;
  return old;
end;
$$;

drop trigger if exists profiles_before_delete_files on public.profiles;
create trigger profiles_before_delete_files before delete on public.profiles
  for each row execute function private.before_profile_deleted_files();

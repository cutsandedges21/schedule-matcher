-- supabase/migrations/0034_one_clock.sql
--
-- Every time in the app is on one clock now, Montreal's, and there is no time
-- zone to choose. A zone somebody set before would keep moving their classes in
-- the database's own checks with no way left to change it back, so it goes.

update public.profiles set timezone = null where timezone is not null;

-- Without "updated the space settings" in everybody's list: nobody did.
alter table public.spaces disable trigger spaces_after_update;
alter table public.spaces disable trigger spaces_touch_updated_at;
update public.spaces set timezone = 'America/Toronto' where timezone <> 'America/Toronto';
alter table public.spaces enable trigger spaces_after_update;
alter table public.spaces enable trigger spaces_touch_updated_at;

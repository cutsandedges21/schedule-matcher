-- supabase/setup/notifications_cron.sql
--
-- Run once in the SQL Editor, after migration 0021 and after deploying
-- deliver-notifications. Replace the two placeholders first. Not a migration:
-- it holds this project's URL and secret, and local tests have no pg_cron.
--
-- Never commit the filled-in version.

create extension if not exists pg_cron;
create extension if not exists pg_net;

select vault.create_secret('https://YOUR-PROJECT-REF.supabase.co/functions/v1/deliver-notifications', 'deliver_url');
select vault.create_secret('YOUR-CRON-SECRET', 'deliver_secret');

-- Send whatever is waiting, every minute. Skips the call when nothing is.
select cron.schedule('deliver-notifications', '* * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'deliver_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'deliver_secret')
    ),
    body := '{}'::jsonb
  )
  where exists (
    select 1 from public.notifications
    where sent_at is null and read_at is null and created_at > now() - interval '1 day'
  );
$$);

-- Write reminders for everyone, every ten minutes.
select cron.schedule('sync-all-reminders', '*/10 * * * *', $$ select public.sync_all_reminders(); $$);

-- To stop both:
--   select cron.unschedule('deliver-notifications');
--   select cron.unschedule('sync-all-reminders');

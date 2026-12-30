-- supabase/setup/notifications_cron.sql
--
-- Calls deliver-notifications once a minute. `node scripts/turn-on-push.mjs`
-- fills this in and runs it. By hand: replace the two placeholders and run it
-- in the SQL Editor, after migration 0021 and after deploying the function.
--
-- Not a migration: it holds this project's URL and secret, and local tests
-- have no pg_cron. Never commit the filled-in version.
--
-- Safe to run again, for example with a new secret.

create extension if not exists pg_cron;
create extension if not exists pg_net;

do $setup$
declare
  r record;
  v_id uuid;
begin
  for r in select * from (values
    ('deliver_url', 'https://YOUR-PROJECT-REF.supabase.co/functions/v1/deliver-notifications'),
    ('deliver_secret', 'YOUR-CRON-SECRET')
  ) as wanted(name, value)
  loop
    select id into v_id from vault.secrets where name = r.name;
    if v_id is null then
      perform vault.create_secret(r.value, r.name);
    else
      perform vault.update_secret(v_id, r.value);
    end if;
  end loop;
end;
$setup$;

-- Send whatever is waiting, every minute. Skips the call when nothing is.
-- Scheduling under the same name replaces the old job.
select cron.schedule('deliver-notifications', '* * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'deliver_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'deliver_secret')
    ),
    body := '{}'::jsonb,
    -- A slow push service gets 10 seconds. Hanging up sooner would log a
    -- failure for a batch that went out.
    timeout_milliseconds := 25000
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

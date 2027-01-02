-- supabase/migrations/0039_error_reports_90_days.sql
--
-- Error reports (0010) are deleted after 90 days. Until now they stayed until
-- the account went, and one sent while signed out has no account to go with, so
-- it stayed for good.
--
-- Privacy clause 9.8 says they are kept until the account is deleted "at the
-- latest". That is still true: the cascade in 0010 is as it was, and this only
-- makes it sooner.
--
-- Once a day, by pg_cron, like the jobs in supabase/setup/notifications_cron.sql.
-- This one holds no address and no secret, so it can be a migration. There is no
-- function on purpose: nothing new for the app to call, and no new rights for
-- anybody. The job runs as the owner of the table, who is not held back by RLS.
--
-- Safe to run again: scheduling under the same name replaces the old job. A
-- missed night is made up for the next one.

-- Only when it is missing. Supabase sets the rights on its tables again at every
-- "create extension", even when there is nothing to create, and that can fail.
do $ext$
begin
  if not exists (select from pg_extension where extname = 'pg_cron') then
    create extension pg_cron;
  end if;
end
$ext$;

-- The database's clock is UTC: this is 3:25 or 4:25 in the morning in Montreal.
select cron.schedule('delete-old-error-reports', '25 8 * * *', $$
  delete from public.client_errors where created_at < now() - interval '90 days';
$$);

-- To see that it runs:
--   select d.start_time, d.status, d.return_message
--     from cron.job_run_details d join cron.job j using (jobid)
--    where j.jobname = 'delete-old-error-reports' order by d.start_time desc limit 5;
-- To stop it:
--   select cron.unschedule('delete-old-error-reports');

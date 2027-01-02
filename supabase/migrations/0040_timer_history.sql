-- supabase/migrations/0040_timer_history.sql
--
-- pg_cron notes every run of every job in cron.job_run_details and never
-- deletes a note. The notifications job runs every minute, so that is over 2 MB
-- a day, and the free plan stops at 500 MB for the whole database. A week of
-- notes is enough to see what went wrong.
--
-- Nothing of a student is in there. Safe to run again: the same name replaces
-- the old job.

select cron.schedule('delete-old-job-runs', '35 8 * * *', $$
  delete from cron.job_run_details where start_time < now() - interval '7 days';
$$);

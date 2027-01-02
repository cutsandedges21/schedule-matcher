// supabase/tests/db/error_reports.test.ts
//
// 0039: error reports are deleted after 90 days. The harness keeps the job that
// pg_cron would run, and these tests run it by hand.
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { createTestDb, query, readMigration, type TestDb, type TestUser } from './harness';

let db: TestDb;
let noah: TestUser;
beforeAll(async () => {
  db = await createTestDb();
  noah = await db.createUser('noah');
}, 60_000);
afterAll(() => db.close());
beforeEach(() => db.admin('delete from public.client_errors'));

const jobs = () =>
  db.admin<{ schedule: string; command: string }>(
    `select schedule, command from cron.job where jobname = 'delete-old-error-reports'`,
  );
async function night() {
  const [job] = await jobs();
  await db.admin(job.command);
}
const report = (message: string, age: string, user: TestUser | null = noah) =>
  db.admin(
    `insert into public.client_errors (user_id, message, source, created_at)
     values ($1, $2, 'window', now() - $3::interval)`,
    [user?.id ?? null, message, age],
  );
const kept = async () =>
  (await db.admin<{ message: string }>('select message from public.client_errors order by created_at desc')).map((row) => row.message);

it('deletes what is older than 90 days and nothing else', async () => {
  await report('today', '0 days');
  await report('89 days', '89 days 23 hours');
  await report('90 days', '90 days 1 minute');
  await report('last year', '400 days');
  await night();
  expect(await kept()).toEqual(['today', '89 days']);
  await night();
  expect(await kept()).toEqual(['today', '89 days']);
});

it('deletes reports sent while signed out too, which have no account to go with', async () => {
  await report('old', '91 days', null);
  await report('new', '1 day', null);
  await night();
  expect(await kept()).toEqual(['new']);
});

it('runs once a day', async () => {
  const [{ schedule }] = await jobs();
  expect(schedule).toMatch(/^\d{1,2} \d{1,2} \* \* \*$/);
});

it('can be applied twice', async () => {
  await report('new', '1 day');
  await report('old', '91 days');
  const before = await jobs();
  await db.admin(`do $file$ begin execute '${readMigration('0039_error_reports_90_days.sql').replace(/'/g, "''")}'; end $file$`);
  expect(await jobs()).toEqual(before);
  expect(before).toHaveLength(1);
  await night();
  expect(await kept()).toEqual(['new']);
});

// Privacy clause 9.8: "until the destruction of your account at the latest".
it('still deletes a recent report with the account', async () => {
  const gone = await db.createUser('gone');
  await report('theirs', '1 day', gone);
  await report('someone else', '2 days');
  await db.admin('delete from auth.users where id = $1', [gone.id]);
  expect(await kept()).toEqual(['someone else']);
});

it('gives nobody new rights over the reports or the job', async () => {
  await report('old', '91 days');
  for (const who of [null, noah.id]) {
    expect(await query(db, who, 'select * from public.client_errors')).toEqual([]);
    // Without "returning", which would hide a delete that went through.
    await query(db, who, 'delete from public.client_errors');
    await expect(query(db, who, 'select * from cron.job')).rejects.toThrow(/permission denied/);
    await expect(query(db, who, `select cron.schedule('x', '* * * * *', 'select 1')`)).rejects.toThrow(/permission denied/);
  }
  expect(await kept()).toEqual(['old']);
});

it('still takes new reports, signed in and signed out', async () => {
  await query(db, noah.id, `insert into public.client_errors (user_id, message, source) values ($1, 'in', 'render')`, [noah.id]);
  await query(db, null, `insert into public.client_errors (message, source) values ('out', 'render')`);
  await night();
  expect((await kept()).sort()).toEqual(['in', 'out']);
});

it('keeps a week of what the timer did (0040)', async () => {
  await db.admin(`insert into cron.job_run_details (start_time) select now() - make_interval(days => d) from unnest(array[0, 6, 8, 60]) d`);
  const [{ command }] = await db.admin<{ command: string }>(`select command from cron.job where jobname = 'delete-old-job-runs'`);
  await db.admin(command);
  expect(await db.admin(`select (now()::date - start_time::date) as days from cron.job_run_details order by 1`)).toEqual([{ days: 0 }, { days: 6 }]);
});

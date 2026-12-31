// supabase/tests/db/policy_acceptances.test.ts
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createTestDb, query, type TestDb, type TestUser } from './harness';

let db: TestDb;
let moss: TestUser;
let noah: TestUser;
beforeAll(async () => {
  db = await createTestDb();
  moss = await db.createUser('moss');
  noah = await db.createUser('noah');
}, 60_000);
afterAll(() => db.close());

const VERSION = new Date().toISOString().slice(0, 10);
const accept = (who: string | null, document = 'privacy', version = VERSION, language = 'en') =>
  db.as(who, (sql) =>
    sql('insert into public.policy_acceptances (document, version, language) values ($1, $2, $3)', [document, version, language]),
  );
const mine = (user: TestUser) =>
  query<{ document: string; language: string; accepted_at: Date }>(db, user.id, 'select * from public.policy_acceptances order by document');

it('keeps what a student accepted, with the time of the database', async () => {
  await accept(moss.id);
  await accept(moss.id, 'terms', VERSION, 'fr');
  const rows = await mine(moss);
  expect(rows.map((row) => [row.document, row.language])).toEqual([
    ['privacy', 'en'],
    ['terms', 'fr'],
  ]);
  expect(Math.abs(Date.now() - new Date(rows[0].accepted_at).getTime())).toBeLessThan(60_000);
});

it('takes the same document once', async () => {
  await expect(accept(moss.id)).rejects.toThrow(/duplicate key/);
});

it('shows nobody else', async () => {
  expect(await mine(noah)).toEqual([]);
  await expect(accept(null)).rejects.toThrow(/permission denied/);
  await expect(db.as(null, (sql) => sql('select * from public.policy_acceptances'))).rejects.toThrow(/permission denied/);
});

it('lets nobody choose the account or the time, or change it later', async () => {
  for (const text of [
    `insert into public.policy_acceptances (user_id, document, version, language) values ('${moss.id}', 'terms', '${VERSION}', 'en')`,
    `insert into public.policy_acceptances (document, version, language, accepted_at) values ('terms', '${VERSION}', 'en', '2020-01-01')`,
    `update public.policy_acceptances set language = 'en'`,
    `delete from public.policy_acceptances`,
  ]) {
    await expect(db.as(noah.id, (sql) => sql(text))).rejects.toThrow(/permission denied/);
  }
});

it('takes only a real document, language and version', async () => {
  await expect(accept(noah.id, 'cookies')).rejects.toThrow(/check constraint/);
  await expect(accept(noah.id, 'terms', VERSION, 'de')).rejects.toThrow(/check constraint/);
  await expect(accept(noah.id, 'terms', '1999-01-01')).rejects.toThrow(/check constraint/);
  await expect(accept(noah.id, 'terms', '2999-01-01')).rejects.toThrow(/row-level security/);
});

it('goes with the account', async () => {
  await db.admin('delete from auth.users where id = $1', [moss.id]);
  expect(await db.admin('select * from public.policy_acceptances')).toEqual([]);
});

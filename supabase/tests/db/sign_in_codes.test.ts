// supabase/tests/db/sign_in_codes.test.ts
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

const make = async (user: TestUser) =>
  (await query<{ code: string }>(db, user.id, 'select public.create_sign_in_code() as code'))[0].code;
const claim = async (code: string) =>
  (await db.admin<{ email: string | null }>('select public.claim_sign_in_code($1) as email', [code]))[0].email;
const email = (user: TestUser) => `${user.username}@example.test`;

it('signs in whoever made the code, once', async () => {
  const code = await make(moss);
  expect(code).toMatch(/^[0-9a-f]{64}$/);
  expect(await claim(code)).toBe(email(moss));
  expect(await claim(code)).toBeNull();
  expect(await claim('0'.repeat(64))).toBeNull();
});

it('keeps only a hash', async () => {
  const code = await make(moss);
  const rows = await db.admin<{ code_hash: string }>('select * from public.sign_in_codes');
  expect(JSON.stringify(rows)).not.toContain(code);
});

it('is no good after 30 minutes', async () => {
  const code = await make(moss);
  await db.admin(`update public.sign_in_codes set expires_at = now() - interval '1 second' where user_id = $1`, [moss.id]);
  expect(await claim(code)).toBeNull();
});

it('keeps the last four of each student', async () => {
  const theirs = await make(noah);
  const codes: string[] = [];
  for (let i = 0; i < 6; i += 1) codes.push(await make(moss));
  const [{ n }] = await db.admin<{ n: number }>('select count(*)::int as n from public.sign_in_codes where user_id = $1', [moss.id]);
  expect(n).toBe(4);
  expect(await claim(codes[0])).toBeNull();
  expect(await claim(codes[5])).toBe(email(moss));
  expect(await claim(theirs)).toBe(email(noah));
});

it('only the server can use a code, and nobody can look at them', async () => {
  const code = await make(moss);
  for (const who of [null, moss.id, noah.id]) {
    await expect(db.as(who, (sql) => sql('select public.claim_sign_in_code($1)', [code]))).rejects.toThrow(/permission denied/);
    await expect(db.as(who, (sql) => sql('select * from public.sign_in_codes'))).rejects.toThrow(/permission denied/);
    await expect(
      db.as(who, (sql) => sql(`insert into public.sign_in_codes (code_hash, user_id) values ('x', $1)`, [noah.id])),
    ).rejects.toThrow(/permission denied/);
  }
  await expect(db.as(null, (sql) => sql('select public.create_sign_in_code()'))).rejects.toThrow(/permission denied/);
  expect(await claim(code)).toBe(email(moss));
});

it('goes with the account', async () => {
  const gone = await db.createUser('gone');
  const code = await make(gone);
  await db.admin('delete from auth.users where id = $1', [gone.id]);
  expect(await claim(code)).toBeNull();
});

// supabase/tests/db/avatars.test.ts
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDb, query, type TestDb, type TestUser } from './harness';

let db: TestDb;
let riley: TestUser;
let noah: TestUser;
beforeAll(async () => {
  db = await createTestDb();
  riley = await db.createUser('riley');
  noah = await db.createUser('noah');
}, 60_000);
afterAll(() => db.close());

/**
 * What the Storage API does with an upload: the bucket's own limits first
 * (they are columns the API reads, not something Postgres enforces), then a
 * row inserted as the caller, where the policies decide.
 */
async function upload(userId: string | null, name: string, { type = 'image/jpeg', size = 40_000 } = {}) {
  const [bucket] = await db.admin<{ file_size_limit: string; allowed_mime_types: string[] }>(
    `select file_size_limit, allowed_mime_types from storage.buckets where id = 'avatars'`
  );
  if (size > Number(bucket.file_size_limit)) throw new Error('too large');
  if (!bucket.allowed_mime_types.includes(type)) throw new Error('wrong type');
  await query(db, userId, `insert into storage.objects (bucket_id, name) values ('avatars', $1)`, [name]);
}

const names = async (userId: string | null) =>
  (await query<{ name: string }>(db, userId, `select name from storage.objects order by name`)).map((r) => r.name);
const remove = (userId: string | null, name: string) =>
  query(db, userId, `delete from storage.objects where name = $1 returning name`, [name]);
const exists = async (name: string) =>
  (await db.admin(`select 1 from storage.objects where name = $1`, [name])).length === 1;

const DENIED = /row-level security/;

describe('uploading', () => {
  it('lets a student put a photo in their own folder', async () => {
    await upload(riley.id, `${riley.id}/own.jpg`);
    expect(await exists(`${riley.id}/own.jpg`)).toBe(true);
  });

  it('refuses every folder that is not theirs', async () => {
    await expect(upload(noah.id, `${riley.id}/planted.jpg`)).rejects.toThrow(DENIED);
    await expect(upload(noah.id, 'loose.jpg')).rejects.toThrow(DENIED);
    await expect(upload(noah.id, `x/${noah.id}/deep.jpg`)).rejects.toThrow(DENIED);
  });

  it('refuses someone who is not signed in', async () => {
    await expect(upload(null, `${riley.id}/anon.jpg`)).rejects.toThrow(DENIED);
  });

  it('takes small JPEGs only', async () => {
    await expect(upload(riley.id, `${riley.id}/a.svg`, { type: 'image/svg+xml' })).rejects.toThrow('wrong type');
    await expect(upload(riley.id, `${riley.id}/a.html`, { type: 'text/html' })).rejects.toThrow('wrong type');
    await expect(upload(riley.id, `${riley.id}/big.jpg`, { size: 200 * 1024 + 1 })).rejects.toThrow('too large');
  });

  it('gives no way into another bucket', async () => {
    await db.admin(`insert into storage.buckets (id, name) values ('other', 'other')`);
    await expect(
      query(db, riley.id, `insert into storage.objects (bucket_id, name) values ('other', $1)`, [`${riley.id}/a.jpg`])
    ).rejects.toThrow(DENIED);
  });
});

describe('listing, replacing and deleting', () => {
  it('shows a student their own files and nobody else’s', async () => {
    await upload(noah.id, `${noah.id}/noah.jpg`);
    expect(await names(noah.id)).toEqual([`${noah.id}/noah.jpg`]);
    expect(await names(riley.id)).toEqual([`${riley.id}/own.jpg`]);
    expect(await names(null)).toEqual([]);
  });

  it('never changes a file in place', async () => {
    const changed = await query(db, riley.id, `update storage.objects set name = $1 returning name`, [
      `${riley.id}/renamed.jpg`,
    ]);
    expect(changed).toEqual([]);
  });

  it('deletes their own file only', async () => {
    expect(await remove(noah.id, `${riley.id}/own.jpg`)).toEqual([]);
    expect(await remove(null, `${riley.id}/own.jpg`)).toEqual([]);
    expect(await exists(`${riley.id}/own.jpg`)).toBe(true);
    expect(await remove(riley.id, `${riley.id}/own.jpg`)).toHaveLength(1);
    expect(await exists(`${riley.id}/own.jpg`)).toBe(false);
  });
});

it('can be run a second time, and puts changed limits back', async () => {
  const file = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'migrations', '0025_avatars.sql');
  await db.admin(`update storage.buckets set file_size_limit = null, allowed_mime_types = null where id = 'avatars'`);
  for (const statement of readFileSync(file, 'utf8').replace(/^--.*$/gm, '').split(';')) {
    if (statement.trim()) await db.admin(statement);
  }
  const [bucket] = await db.admin(
    `select public, file_size_limit::int as size, allowed_mime_types as types from storage.buckets where id = 'avatars'`
  );
  expect(bucket).toEqual({ public: true, size: 204800, types: ['image/jpeg'] });
  await upload(riley.id, `${riley.id}/again.jpg`);
  await expect(upload(noah.id, `${riley.id}/again2.jpg`)).rejects.toThrow(DENIED);
});

// supabase/tests/db/space_files.test.ts
//
// Migration 0031: files in a space. Who can put one there, open it and delete
// it, how much fits, and what goes when a space or an account goes.
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FILE_MAX_BYTES, FILE_TYPES } from '../../../src/domain/spaceFiles';
import { createTestDb, query, type TestDb, type TestUser } from './harness';
import { spaceWith } from './fixtures';

const DENIED = /row-level security/;
const MB = 1024 * 1024;

let db: TestDb;
let spaceId: string;
let owner: TestUser;
let ana: TestUser;
let ben: TestUser;
let outsider: TestUser;

beforeAll(async () => {
  db = await createTestDb();
}, 120_000);
afterAll(() => db?.close());

beforeEach(async () => {
  await db.admin(`delete from storage.objects`);
  const made = await spaceWith(db, 2, 'sf');
  spaceId = made.spaceId;
  owner = made.owner;
  [ana, ben] = made.members;
  outsider = await db.createUser('sf_out');
});

const newPath = (space = spaceId, type = 'pdf') => `${space}/${randomUUID()}.${type}`;

/** What Storage does with an upload: a row as the caller, stamped with who that is, then its size. */
async function upload(user: TestUser | null, path = newPath(), size = 1000) {
  await query(db, user?.id ?? null, `insert into storage.objects (bucket_id, name, owner_id) values ('space-files', $1, $2)`, [path, user?.id ?? null]);
  await db.admin(`update storage.objects set metadata = jsonb_build_object('size', $2::int) where name = $1`, [path, size]);
  return path;
}

const save = (user: TestUser, path: string, name = 'Report.pdf', size = 5) =>
  query<{ id: string; file_size: number }>(
    db,
    user.id,
    `insert into public.space_resources (space_id, title, file_path, file_name, file_size, category, created_by)
     values ($1, 'Report', $2, $3, $4, 'project', $5) returning id, file_size`,
    [spaceId, path, name, size, user.id]
  );
const seen = async (user: TestUser | null) =>
  (await query<{ name: string }>(db, user?.id ?? null, `select name from storage.objects where bucket_id = 'space-files'`)).map((r) => r.name);
const erase = async (user: TestUser | null, path: string) =>
  (await query(db, user?.id ?? null, `delete from storage.objects where name = $1 returning name`, [path])).length;

it('takes the types and the size the app offers, and is not public', async () => {
  const [bucket] = await db.admin<{ public: boolean; size: number; types: string[] }>(
    `select public, file_size_limit::int as size, allowed_mime_types as types from storage.buckets where id = 'space-files'`
  );
  expect(bucket.public).toBe(false);
  expect(bucket.size).toBe(FILE_MAX_BYTES);
  expect([...bucket.types].sort()).toEqual([...new Set(Object.values(FILE_TYPES))].sort());
  for (const type of Object.keys(FILE_TYPES)) await expect(upload(ana, newPath(spaceId, type))).resolves.toBeTruthy();
});

describe('uploading', () => {
  it('is for members of that space', async () => {
    await upload(ana);
    await expect(upload(outsider)).rejects.toThrow(DENIED);
    await expect(upload(null)).rejects.toThrow(DENIED);
  });

  it('refuses addresses the app would not make', async () => {
    const id = randomUUID();
    for (const path of [`${id}.pdf`, `${spaceId}/report.pdf`, `${spaceId}/${id}.exe`, `${spaceId}/${id}.html`, `${spaceId}/x/${id}.pdf`, `not-a-space/${id}.pdf`]) {
      await expect(upload(ana, path), path).rejects.toThrow(DENIED);
    }
  });

  it('never changes a file in place', async () => {
    await upload(ana);
    expect(await query(db, ana.id, `update storage.objects set name = $1 returning name`, [newPath()])).toEqual([]);
  });
});

describe('how much fits', () => {
  it('stops at 50 MB in one space, and starts again when something is removed', async () => {
    for (let i = 0; i < 4; i += 1) await upload(ana, newPath(), 10 * MB);
    const last = await upload(ben, newPath(), 10 * MB);
    await expect(upload(ben)).rejects.toThrow(DENIED);
    await erase(ben, last);
    await upload(ben);
  });

  it('stops at 100 MB a student, wherever it is', async () => {
    const other = await spaceWith(db, 0, 'sf_big');
    await db.admin(`insert into storage.objects (bucket_id, name, owner_id, metadata) values ('space-files', $1, $2, $3)`, [
      newPath(other.spaceId), ana.id, JSON.stringify({ size: 100 * MB }),
    ]);
    await expect(upload(ana)).rejects.toThrow(DENIED);
    await upload(ben);
  });

  it('stops at 800 MB for everyone, and does not count profile photos', async () => {
    const other = await spaceWith(db, 0, 'sf_all');
    const fill = (bucket: string, path: string) =>
      db.admin(`insert into storage.objects (bucket_id, name, owner_id, metadata) values ($1, $2, $3, $4)`, [bucket, path, other.owner.id, JSON.stringify({ size: 800 * MB })]);
    await fill('avatars', `${other.owner.id}/a.jpg`);
    await upload(ana);
    await fill('space-files', newPath(other.spaceId));
    await expect(upload(ana)).rejects.toThrow(DENIED);
  });
});

describe('the row of a file', () => {
  it('is saved for the group with the size Storage measured', async () => {
    const [row] = await save(ana, await upload(ana, newPath(), 2048));
    expect(row.file_size).toBe(2048);
    expect(await query(db, ben.id, `select file_name from public.space_resources where id = $1`, [row.id])).toEqual([{ file_name: 'Report.pdf' }]);
    expect(await query(db, outsider.id, `select 1 from public.space_resources where id = $1`, [row.id])).toEqual([]);
  });

  it('needs a file that is there, from the same student, in the same space', async () => {
    await expect(save(ana, newPath())).rejects.toThrow('did not arrive');
    await expect(save(ben, await upload(ana))).rejects.toThrow('did not arrive');
    const other = await spaceWith(db, 0, 'sf_two');
    await expect(save(ana, await upload(other.owner, newPath(other.spaceId)))).rejects.toThrow('did not arrive');
  });

  it('cannot carry a name that ends in something else', async () => {
    const path = await upload(ana);
    for (const name of ['Report.exe', 'Report.pdf.exe', 'Report', '../Report.pdf', 'Re\nport.pdf']) {
      await expect(save(ana, path, name), name).rejects.toThrow(/space_resources_file_name/);
    }
    await save(ana, path, 'Étude de cas (v2).PDF');
  });

  it('is a link or a file, never both or neither', async () => {
    const [row] = await save(ana, await upload(ana));
    await expect(query(db, ana.id, `update public.space_resources set url = 'https://a.example' where id = $1`, [row.id])).rejects.toThrow(/link_or_file/);
    await expect(
      query(db, ana.id, `insert into public.space_resources (space_id, title, created_by) values ($1, 'x', $2)`, [spaceId, ana.id])
    ).rejects.toThrow(/link_or_file/);
    await expect(query(db, ana.id, `update public.space_resources set file_path = $2 where id = $1`, [row.id, newPath()])).rejects.toThrow(/permission denied/);
  });
});

describe('opening and deleting', () => {
  it('shows members the files of their space and nobody else', async () => {
    const path = await upload(ana);
    expect(await seen(ben)).toEqual([path]);
    expect(await seen(outsider)).toEqual([]);
    expect(await seen(null)).toEqual([]);
  });

  it('lets whoever uploaded it, or a manager, delete it', async () => {
    const path = await upload(ana);
    expect(await erase(ben, path)).toBe(0);
    expect(await erase(outsider, path)).toBe(0);
    expect(await erase(owner, path)).toBe(1);
    expect(await erase(ana, await upload(ana))).toBe(1);
  });

  it('closes the space’s files to someone who left, but not their own', async () => {
    const mine = await upload(ana);
    const theirs = await upload(ben);
    await query(db, ana.id, `select public.leave_space($1)`, [spaceId]);
    expect(await seen(ana)).toEqual([mine]);
    expect(await erase(ana, theirs)).toBe(0);
    expect(await erase(ana, mine)).toBe(1);
  });
});

describe('deleting an account', () => {
  const going = async (user: TestUser | null) =>
    (await query<{ path: string }>(db, user?.id ?? null, `select my_space_files as path from public.my_space_files()`)).map((r) => r.path).sort();

  it('names their own files everywhere, and all files of a space that ends with them', async () => {
    const mine = await upload(ana);
    await upload(ben);
    expect(await going(ana)).toEqual([mine]);

    const left = await upload(ben);
    await query(db, ben.id, `select public.leave_space($1)`, [spaceId]);
    expect(await going(ben)).toContain(left);

    await query(db, ana.id, `select public.leave_space($1)`, [spaceId]);
    expect(await going(owner)).toHaveLength(3);
    expect(await going(outsider)).toEqual([]);
    await expect(going(null)).rejects.toThrow(/permission denied/);
  });

  it('takes the rows of their files along, and leaves their links to the group', async () => {
    const [row] = await save(ana, await upload(ana));
    const [link] = await query<{ id: string }>(
      db, ana.id, `insert into public.space_resources (space_id, title, url, created_by) values ($1, 'Doc', 'https://a.example', $2) returning id`, [spaceId, ana.id]
    );
    await query(db, ana.id, `select public.delete_account()`);
    const left = await db.admin<{ id: string }>(`select id from public.space_resources where id = any($1)`, [[row.id, link.id]]);
    expect(left).toEqual([{ id: link.id }]);
  });

  it('works for someone who was alone in a space with files', async () => {
    const solo = await spaceWith(db, 0, 'sf_solo');
    const path = await upload(solo.owner, newPath(solo.spaceId));
    await query(db, solo.owner.id, `insert into public.space_resources (space_id, title, file_path, file_name, file_size, created_by) values ($1, 'x', $2, 'x.pdf', 1, $3)`, [solo.spaceId, path, solo.owner.id]);
    await query(db, solo.owner.id, `select public.delete_account()`);
    expect(await db.admin(`select 1 from public.spaces where id = $1`, [solo.spaceId])).toEqual([]);
  });
});

it('can be run a second time', async () => {
  const file = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'migrations', '0031_space_files.sql');
  const path = await upload(ana);
  await save(ana, path);
  // One statement at a time, minding the $$ bodies.
  const parts = readFileSync(file, 'utf8').replace(/^\s*--.*$/gm, '').split('$$');
  const statements: string[] = [''];
  parts.forEach((part, i) => {
    if (i % 2 === 1) statements[statements.length - 1] += `$$${part}$$`;
    else part.split(';').forEach((piece, j) => (j === 0 ? (statements[statements.length - 1] += piece) : statements.push(piece)));
  });
  for (const statement of statements) if (statement.trim()) await db.admin(statement);
  expect(await seen(ben)).toEqual([path]);
  await upload(ben);
});

// supabase/tests/db/invite_loop.test.ts
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDb, query, type TestDb } from './harness';
import { createSpace, spaceWith } from './fixtures';

let db: TestDb;
beforeAll(async () => {
  db = await createTestDb();
}, 60_000);
afterAll(() => db.close());

async function makeLink(userId: string, spaceId: string) {
  const [row] = await query<{ id: string; code: string }>(
    db, userId, `select id, code from public.create_space_invite($1, 720, null)`, [spaceId]
  );
  return row;
}
async function preview(userId: string | null, code: string) {
  const [{ p }] = await query<{ p: Record<string, unknown> }>(db, userId, `select public.preview_space_invite($1) as p`, [code]);
  return p;
}

describe('an invite link, signed out', () => {
  it('shows the space, without its description or anyone in it', async () => {
    const { spaceId, owner } = await spaceWith(db, 2, 'out');
    await query(db, owner.id, `update public.spaces set description = 'Library, room 210' where id = $1`, [spaceId]);
    const { code } = await makeLink(owner.id, spaceId);

    expect(await preview(null, code)).toEqual({
      status: 'valid', space_id: spaceId, name: 'out space', kind: 'class',
      description: null, member_count: 3, visibility: 'private',
    });
    const visitor = await db.createUser('out_vis');
    expect(await preview(visitor.id, code)).toMatchObject({ status: 'valid', description: 'Library, room 210' });
  });

  it('says nothing about the space once the link is off, or for a made-up code', async () => {
    const { spaceId, owner } = await spaceWith(db, 0, 'off');
    const { id, code } = await makeLink(owner.id, spaceId);
    await query(db, owner.id, `select public.revoke_space_invite($1)`, [id]);
    expect(await preview(null, code)).toEqual({ status: 'revoked' });
    expect(await preview(null, 'not-a-real-code-at-all')).toEqual({ status: 'invalid' });
  });

  it('opens nothing else', async () => {
    const { spaceId, owner } = await spaceWith(db, 0, 'shut');
    const { code } = await makeLink(owner.id, spaceId);
    await expect(query(db, null, `select public.join_space_with_code($1)`, [code])).rejects.toThrow(/permission denied/);
    await expect(query(db, null, `select * from public.create_space_invite($1, 24, null)`, [spaceId])).rejects.toThrow(/permission denied/);
    for (const table of ['spaces', 'space_members', 'space_invites']) {
      expect(await query(db, null, `select 1 from public.${table}`).catch(() => [])).toEqual([]);
    }
  });
});

describe('a link for every member', () => {
  it('counts the limit per person', async () => {
    const { spaceId, owner, members } = await spaceWith(db, 1, 'lim');
    for (let i = 0; i < 19; i += 1) await makeLink(owner.id, spaceId);
    await expect(makeLink(owner.id, spaceId)).rejects.toThrow(/already have 20 active links/);
    expect((await makeLink(members[0].id, spaceId)).code).toBeTruthy();
  });

  it('turns it on in older spaces that never answered, and keeps a no', async () => {
    const owner = await db.createUser('old_own');
    const untouched = await createSpace(db, owner, 'Untouched');
    const saidNo = await createSpace(db, owner, 'Said no');
    // How a space from before 0020 looks: off, and nothing in its history about it.
    await db.admin(`alter table public.spaces disable trigger user`);
    await db.admin(`update public.spaces set members_can_invite = false, updated_at = '2026-11-01' where id = $1`, [untouched]);
    await db.admin(`alter table public.spaces enable trigger user`);
    await query(db, owner.id, `update public.spaces set members_can_invite = false where id = $1`, [saidNo]);

    const sql = readFileSync(join(__dirname, '../../migrations/0037_invite_loop.sql'), 'utf8');
    const start = sql.indexOf('alter table public.spaces disable trigger');
    for (const statement of sql.slice(start).split(';').map((s) => s.trim()).filter(Boolean)) await db.admin(statement);

    const rows = await db.admin<{ id: string; can: boolean; day: string }>(
      `select id, members_can_invite as can, to_char(updated_at, 'YYYY-MM-DD') as day from public.spaces where id = any($1)`,
      [[untouched, saidNo]]
    );
    expect(rows.find((r) => r.id === untouched)).toMatchObject({ can: true, day: '2026-11-01' });
    expect(rows.find((r) => r.id === saidNo)).toMatchObject({ can: false });
    const notes = await db.admin(`select 1 from public.space_activity where space_id = $1 and verb = 'space.updated'`, [untouched]);
    expect(notes).toHaveLength(0);

    // The triggers are back on.
    await query(db, owner.id, `update public.spaces set description = 'x' where id = $1`, [untouched]);
    expect(await db.admin(`select 1 from public.space_activity where space_id = $1 and verb = 'space.updated'`, [untouched])).toHaveLength(1);
  });
});

describe('a friend link, signed out', () => {
  const photoOf = async (username: string) =>
    (await query<{ url: string | null }>(db, null, `select public.friend_invite_photo($1) as url`, [username]))[0].url;

  it('gives the photo they added, and never the Google one or a borrowed one', async () => {
    const user = await db.createUser('pic');
    const other = await db.createUser('pic_o');
    const set = (url: string | null) => db.admin(`update public.profiles set avatar_url = $2 where id = $1`, [user.id, url]);
    const file = (id: string) => `https://x.supabase.co/storage/v1/object/public/avatars/${id}/11111111-1111-1111-1111-111111111111.jpg`;

    await set(file(user.id));
    expect(await photoOf(user.username)).toBe(file(user.id));
    for (const url of ['https://lh3.googleusercontent.com/a/abc', file(other.id), null]) {
      await set(url);
      expect(await photoOf(user.username)).toBeNull();
    }
    expect(await photoOf('nobody_here')).toBeNull();
  });
});

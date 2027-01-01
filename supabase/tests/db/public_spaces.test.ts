// supabase/tests/db/public_spaces.test.ts
//
// Migration 0023: what an outsider can learn about a public space, one-tap
// joining, and what keeps a stranger out once they have been thrown out.
import { readFileSync } from 'node:fs';
import { join as joinPath } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MAX_PUBLIC_SPACES, REPORTS_TO_HOLD } from '../../../src/domain/spaces';
import { createTestDb, query, type TestDb, type TestUser } from './harness';
import { addMember, createSpace, daysFromNow, plusMinutes, roleOf, spaceWith } from './fixtures';

let db: TestDb;
beforeAll(async () => {
  db = await createTestDb();
  // These plan around today, whenever that is, so no semester may be over then.
  await db.admin(`delete from public.school_terms`);
}, 120_000);
afterAll(() => db?.close());
// Each test starts with an empty list.
beforeEach(() => db.admin(`update public.spaces set visibility = 'private'`));

interface Listed extends Record<string, unknown> {
  id: string;
  name: string;
  school: string | null;
  member_count: number;
  next_start: Date | null;
  free: boolean | null;
  joined: boolean;
}
const list = (user: TestUser) => query<Listed>(db, user.id, `select * from public.public_spaces()`);
const setVisibility = (user: TestUser, spaceId: string, visibility: string, school: string | null = null) =>
  query(db, user.id, `select public.set_space_visibility($1, $2, $3)`, [spaceId, visibility, school]);
const join = (user: TestUser, spaceId: string) => query(db, user.id, `select public.join_public_space($1)`, [spaceId]);
const report = (user: TestUser, spaceId: string, reason: string | null = null) =>
  query(db, user.id, `select public.report_space($1, $2)`, [spaceId, reason]);
const shareOf = async (spaceId: string, user: TestUser) =>
  (await db.admin<{ share_level: string }>(`select share_level from public.space_members where space_id = $1 and user_id = $2`, [spaceId, user.id]))[0]
    ?.share_level;
const notices = (user: TestUser) =>
  query<{ title: string; body: string | null; link: string }>(db, user.id, `select title, body, link from public.notifications order by created_at desc`);

async function publicSpace(prefix: string, name = `${prefix} open`): Promise<{ owner: TestUser; spaceId: string }> {
  const owner = await db.createUser(`${prefix}_o`);
  const spaceId = await createSpace(db, owner, name);
  await setVisibility(owner, spaceId, 'public');
  return { owner, spaceId };
}

const addEvent = (owner: TestUser, spaceId: string, startsAt: string, repeatUntil: string | null = null) =>
  query(db, owner.id, `select public.create_space_event($1, 'Secret title', $2, $3, 'America/Toronto', null, 'Room B-314', null, $4, null)`, [
    spaceId,
    startsAt,
    plusMinutes(startsAt, 60),
    repeatUntil,
  ]);

describe('going public', () => {
  it('starts private, and only the owner can change that', async () => {
    const { spaceId, owner, members } = await spaceWith(db, 2, 'gp');
    const [admin, member] = members;
    await query(db, owner.id, `select public.set_member_role($1, $2, 'admin')`, [spaceId, admin.id]);
    expect(await list(member)).toEqual([]);

    await expect(setVisibility(admin, spaceId, 'public')).rejects.toThrow(/Only the owner/);
    await expect(setVisibility(member, spaceId, 'public')).rejects.toThrow(/Only the owner/);
    await expect(query(db, owner.id, `update public.spaces set visibility = 'public' where id = $1`, [spaceId])).rejects.toThrow(/permission denied/);
    await expect(setVisibility(owner, spaceId, 'secret')).rejects.toThrow(/either private or public/);

    await setVisibility(owner, spaceId, 'public', 'vanier');
    expect(await list(member)).toMatchObject([{ id: spaceId, school: 'vanier', member_count: 3, joined: true }]);
    await setVisibility(owner, spaceId, 'public', 'dawson');
    expect((await list(member))[0].school).toBe('dawson');
    await setVisibility(owner, spaceId, 'private');
    expect(await list(member)).toEqual([]);
    expect(await roleOf(db, spaceId, member.id)).toBe('member');
  });

  it('hides everyone’s schedule again and tells them', async () => {
    const { spaceId, owner, members } = await spaceWith(db, 1, 'gh');
    const [member] = members;
    await query(db, member.id, `update public.space_members set share_level = 'details' where space_id = $1 and user_id = $2`, [spaceId, member.id]);

    await setVisibility(owner, spaceId, 'public');
    expect([await shareOf(spaceId, owner), await shareOf(spaceId, member)]).toEqual(['hidden', 'hidden']);
    expect((await notices(member))[0]).toEqual({
      title: '"gh space" is now public',
      body: 'Anyone can find it and join. Your schedule is hidden there until you turn it on.',
      link: `/spaces/${spaceId}/settings`,
    });
    expect((await notices(owner)).filter((n) => n.title.includes('now public'))).toEqual([]);

    const share = (level: string) =>
      query(db, member.id, `update public.space_members set share_level = $3 where space_id = $1 and user_id = $2`, [spaceId, member.id, level]);
    await expect(share('details')).rejects.toThrow(/Class names stay hidden/);
    await share('busy');
    await setVisibility(owner, spaceId, 'private');
    expect(await shareOf(spaceId, member)).toBe('busy');
    await share('details');
  });

  it(`allows ${MAX_PUBLIC_SPACES} per owner`, async () => {
    const owner = await db.createUser('mx_o');
    for (let i = 0; i < MAX_PUBLIC_SPACES; i += 1) await setVisibility(owner, await createSpace(db, owner, `Open ${i}`), 'public');
    await expect(setVisibility(owner, await createSpace(db, owner, 'One more'), 'public')).rejects.toThrow(/the most allowed/);
  });
});

describe('from outside', () => {
  it('shows a name, a head count and a time, and never who or where', async () => {
    const { owner, spaceId } = await publicSpace('out');
    const outsider = await db.createUser('out_x');
    const start = daysFromNow(3, 18);
    await addEvent(owner, spaceId, start);

    const [row] = await list(outsider);
    expect(Object.keys(row).sort()).toEqual(['description', 'free', 'id', 'joined', 'kind', 'member_count', 'name', 'next_start', 'school']);
    expect(row).toMatchObject({ name: 'out open', member_count: 1, joined: false, next_start: new Date(start) });
    expect(JSON.stringify(row)).not.toMatch(/Secret|B-314|out_o/);

    for (const table of ['spaces where id', 'space_members where space_id', 'space_events where space_id', 'space_activity where space_id']) {
      expect(await query(db, outsider.id, `select * from public.${table} = $1`, [spaceId]), table).toEqual([]);
    }
  });

  it('is closed to anyone signed out', async () => {
    const { spaceId } = await publicSpace('an');
    await expect(query(db, null, `select * from public.public_spaces()`)).rejects.toThrow(/permission denied/);
    await expect(query(db, null, `select public.join_public_space($1)`, [spaceId])).rejects.toThrow(/permission denied/);
  });

  it('finds the next meetup of a weekly event, and skips a cancelled one', async () => {
    const { owner, spaceId } = await publicSpace('wk');
    const outsider = await db.createUser('wk_x');
    await addEvent(owner, spaceId, daysFromNow(1, 18));
    await db.admin(`update public.space_events set status = 'cancelled' where space_id = $1`, [spaceId]);
    expect((await list(outsider))[0].next_start).toBeNull();

    // Started ten days ago, every week for two months: the next one is in four days.
    await addEvent(owner, spaceId, daysFromNow(1, 18), daysFromNow(60).slice(0, 10));
    await db.admin(
      `update public.space_events set starts_at = starts_at - interval '11 days', ends_at = ends_at - interval '11 days' where space_id = $1 and status = 'confirmed'`,
      [spaceId],
    );
    const next = (await list(outsider))[0].next_start!;
    expect(Math.round((next.getTime() - Date.now()) / 86_400_000)).toBeGreaterThanOrEqual(3);
    expect(next.getTime() - Date.now()).toBeLessThan(5 * 86_400_000);
  });

  it('says whether you are free then, once you have classes to go by, and puts those first', async () => {
    const student = await db.createUser('fr_x');
    const clash = await publicSpace('fa', 'During class');
    const fits = await publicSpace('fb', 'After class');
    const quiet = await publicSpace('fc', 'Nothing planned');
    // 14:00 to 15:00 UTC, whichever weekday that is in Montreal.
    const [{ weekday, minute }] = await db.admin<{ weekday: number; minute: number }>(
      `select extract(isodow from t)::int as weekday, (extract(hour from t) * 60)::int as minute from (select $1::timestamptz at time zone 'America/Toronto' as t) x`,
      [daysFromNow(2, 14)],
    );
    await addEvent(clash.owner, clash.spaceId, daysFromNow(2, 14));
    await addEvent(fits.owner, fits.spaceId, daysFromNow(2, 20));

    expect((await list(student)).map((s) => s.free)).toEqual([null, null, null]);
    await db.admin(`insert into public.classes (user_id, name, days, start_minute, end_minute, color) values ($1, 'BIO', $2, $3, $4, 'indigo')`, [
      student.id,
      [weekday],
      minute,
      minute + 60,
    ]);
    expect((await list(student)).map((s) => [s.name, s.free])).toEqual([
      ['After class', true],
      ['During class', false],
      ['Nothing planned', null],
    ]);
    expect(quiet.spaceId).toBeTruthy();
  });
});

describe('joining', () => {
  it('takes one tap, keeps your schedule hidden, and tells the owner', async () => {
    const { owner, spaceId } = await publicSpace('jn');
    const first = await db.createUser('jn_a');
    const second = await db.createUser('jn_b');
    await join(first, spaceId);
    await join(first, spaceId);
    await join(second, spaceId);

    expect([await roleOf(db, spaceId, first.id), await shareOf(spaceId, first)]).toEqual(['member', 'hidden']);
    expect((await list(first))[0]).toMatchObject({ joined: true, member_count: 3 });
    const joined = (await notices(owner)).filter((n) => n.title.includes('joined'));
    expect(joined).toEqual([{ title: `@${second.username} joined "jn open"`, body: null, link: `/spaces/${spaceId}/members` }]);
  });

  it('starts hidden through an invite link too, and the link says it is public', async () => {
    const { owner, spaceId } = await publicSpace('jl');
    const friend = await db.createUser('jl_a');
    const [{ code }] = await query<{ code: string }>(db, owner.id, `select code from public.create_space_invite($1, 24, null)`, [spaceId]);
    const [{ preview }] = await query<{ preview: { visibility: string } }>(db, friend.id, `select public.preview_space_invite($1) as preview`, [code]);
    expect(preview.visibility).toBe('public');
    await query(db, friend.id, `select public.join_space_with_code($1)`, [code]);
    expect(await shareOf(spaceId, friend)).toBe('hidden');
  });

  it('says the same thing for private, reported and made up', async () => {
    const student = await db.createUser('jx_a');
    const owner = await db.createUser('jx_o');
    const closed = await createSpace(db, owner);
    await expect(join(student, closed)).rejects.toThrow(/not open to join/);
    await expect(join(student, '00000000-0000-4000-8000-000000000000')).rejects.toThrow(/not open to join/);
  });
});

describe('being removed', () => {
  it('shuts every door until an admin opens one', async () => {
    const { owner, spaceId } = await publicSpace('rm');
    const friend = await db.createUser('rm_f');
    const pest = await db.createUser('rm_p');
    await addMember(db, spaceId, owner, friend);
    await join(pest, spaceId);
    await query(db, owner.id, `select public.remove_space_member($1, $2)`, [spaceId, pest.id]);

    expect(await list(pest)).toEqual([]);
    await expect(join(pest, spaceId)).rejects.toThrow(/You were removed/);
    await expect(addMember(db, spaceId, friend, pest)).rejects.toThrow(/You were removed/);
    await expect(query(db, friend.id, `select public.invite_to_space($1, $2)`, [spaceId, pest.username])).rejects.toThrow(
      /Only an admin can invite them back/,
    );
    expect(await query(db, pest.id, `select * from public.space_invitations`)).toEqual([]);

    const [{ id }] = await query<{ id: string }>(db, owner.id, `select public.invite_to_space($1, $2) as id`, [spaceId, pest.username]);
    await query(db, pest.id, `select public.accept_space_invitation($1)`, [id]);
    expect(await roleOf(db, spaceId, pest.id)).toBe('member');
  });

  it('is not the same as leaving', async () => {
    const { spaceId } = await publicSpace('lv');
    const student = await db.createUser('lv_a');
    await join(student, spaceId);
    await query(db, student.id, `select public.leave_space($1)`, [spaceId]);
    await join(student, spaceId);
    expect(await roleOf(db, spaceId, student.id)).toBe('member');
  });

  it('keeps the list of who was removed to itself', async () => {
    const { owner } = await publicSpace('bn');
    await expect(query(db, owner.id, `select * from public.space_bans`)).rejects.toThrow(/permission denied/);
  });
});

describe('reports', () => {
  it(`takes a space off the list at ${REPORTS_TO_HOLD} students, not ${REPORTS_TO_HOLD} taps`, async () => {
    const { spaceId } = await publicSpace('rp');
    const reporters = await Promise.all(Array.from({ length: REPORTS_TO_HOLD }, () => db.createUser('rp_x')));
    const [first, ...others] = reporters;
    for (let i = 0; i < REPORTS_TO_HOLD + 1; i += 1) await report(first, spaceId, 'Rude name');
    expect(await list(first)).toHaveLength(1);

    for (const student of others) await report(student, spaceId);
    expect(await list(first)).toEqual([]);
    await expect(join(first, spaceId)).rejects.toThrow(/not open to join/);

    await db.admin(`update public.space_reports set resolved_at = now() where space_id = $1`, [spaceId]);
    expect(await list(first)).toHaveLength(1);
  });

  it('outlives the space, and nobody can read it from the app', async () => {
    const { owner, spaceId } = await publicSpace('rk', 'Mean group');
    const student = await db.createUser('rk_a');
    await report(student, spaceId, '  They posted my photo  ');
    await query(db, owner.id, `delete from public.spaces where id = $1`, [spaceId]);
    expect(await db.admin(`select space_id, space_name, owner_id, reporter_id, reason from public.space_reports where reporter_id = $1`, [student.id])).toEqual([
      { space_id: null, space_name: 'Mean group', owner_id: owner.id, reporter_id: student.id, reason: 'They posted my photo' },
    ]);
    for (const reader of [student.id, owner.id]) {
      await expect(query(db, reader, `select * from public.space_reports`)).rejects.toThrow(/permission denied/);
    }
  });

  it('reaches the official account', async () => {
    const { spaceId } = await publicSpace('rn', 'Loud group');
    const official = await db.createUser('official');
    await db.admin(`update public.profiles set pinned = true where id = $1`, [official.id]);
    await report(await db.createUser('rn_a'), spaceId, 'Spam');
    expect((await notices(official))[0]).toEqual({ title: 'Reported: "Loud group"', body: 'Spam', link: '/spaces?show=public' });
  });

  it('can be handled with the commands in the README', async () => {
    const { spaceId } = await publicSpace('rd', 'Rude group');
    await report(await db.createUser('rd_a'), spaceId, 'Rude name');
    const readme = readFileSync(joinPath(__dirname, '../../../README.md'), 'utf8').replaceAll('\r\n', '\n');
    const block = /\*\*Reports\*\*[\s\S]*?```sql\n([\s\S]*?)```/.exec(readme)![1];
    const [open, resolve, takeDown] = block
      .replaceAll('<space id>', spaceId)
      .split(/;\n/)
      .filter((statement) => statement.trim());

    expect(await db.admin(open)).toContainEqual(expect.objectContaining({ space_name: 'Rude group', reason: 'Rude name', space_id: spaceId }));
    await db.admin(resolve);
    expect(await db.admin(open)).not.toContainEqual(expect.objectContaining({ space_id: spaceId }));
    await db.admin(takeDown);
    expect(await db.admin(`select space_id from public.space_reports where space_name = 'Rude group'`)).toEqual([{ space_id: null }]);
  });

  it('does not confirm a private space to an outsider', async () => {
    const { spaceId, members } = await spaceWith(db, 1, 'rq');
    const outsider = await db.createUser('rq_x');
    await expect(report(outsider, spaceId)).rejects.toThrow(/no longer exists/);
    await report(members[0], spaceId);
  });
});

// supabase/tests/db/coursework.test.ts
//
// Migration 0027: who can see and change coursework, and what a sync does to
// the list that is already there.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { spaceWith } from './fixtures';
import { createTestDb, query, type TestDb, type TestUser } from './harness';

let db: TestDb;
let moss: TestUser;
let other: TestUser;

beforeAll(async () => {
  db = await createTestDb();
  moss = await db.createUser('cw_a');
  other = await db.createUser('cw_b');
}, 120_000);
afterAll(() => db?.close());
beforeEach(async () => {
  await db.admin(`delete from public.coursework`);
  await db.admin(`delete from public.coursework_sync`);
  await db.admin(`insert into public.coursework_sync (user_id, enabled) values ($1, true)`, [moss.id]);
  await db.admin(`update public.profiles set school = null where id = $1`, [moss.id]);
});

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const item = (id: string, over: Record<string, unknown> = {}) => ({
  source_id: `lea:${id}`,
  kind: 'test',
  title: `Test ${id}`,
  course_name: 'Calculus 2',
  course_code: '201NYBRE',
  section: '00001',
  due_at: inDays(5),
  all_day: false,
  ...over,
});

/** As the Edge Function would: signed in with the service role. */
async function asServer<T>(work: () => Promise<T>): Promise<T> {
  await db.admin(`set role service_role`);
  try {
    return await work();
  } finally {
    await db.admin(`reset role`);
  }
}
const sync = (items: unknown, user = moss) =>
  asServer(async () => (await db.admin<{ n: number }>(`select public.replace_coursework($1, $2::jsonb) as n`, [user.id, JSON.stringify(items)]))[0].n);
const mark = (status: string, user = moss) => asServer(() => db.admin(`select public.mark_coursework_sync($1, $2)`, [user.id, status]));
const titles = async (reader: string | null = moss.id) =>
  (await query<{ title: string }>(db, reader, `select title from public.coursework order by title`)).map((r) => r.title);
const state = async () => (await db.admin(`select enabled, status, last_ok_at, last_try_at from public.coursework_sync where user_id = $1`, [moss.id]))[0];

describe('reading coursework', () => {
  it('is for its owner only, not a friend, a space member, a stranger or anyone signed out', async () => {
    const { members, owner } = await spaceWith(db, 1, 'cw_sp');
    await db.admin(`insert into public.coursework_sync (user_id, enabled) values ($1, true)`, [owner.id]);
    await db.admin(`insert into public.friendships (requester_id, addressee_id, status) values ($1, $2, 'accepted')`, [owner.id, other.id]);
    await sync([item('1')], owner);

    expect(await titles(owner.id)).toEqual(['Test 1']);
    expect(await titles(members[0].id)).toEqual([]);
    expect(await titles(other.id)).toEqual([]);
    expect(await titles(moss.id)).toEqual([]);
    await expect(titles(null)).rejects.toThrow(/permission denied/);

    const syncRows = (id: string) => query(db, id, `select user_id from public.coursework_sync where user_id = $1`, [owner.id]);
    expect(await syncRows(owner.id)).toHaveLength(1);
    expect(await syncRows(other.id)).toEqual([]);
    await expect(query(db, null, `select * from public.coursework_sync`)).rejects.toThrow(/permission denied/);
  });
});

describe('changing coursework', () => {
  it('lets the owner tick done and nothing else', async () => {
    await sync([item('1')]);
    await query(db, moss.id, `update public.coursework set done_at = now()`);
    expect(await query(db, moss.id, `select done_at is not null as done from public.coursework`)).toEqual([{ done: true }]);

    for (const sql of [
      `update public.coursework set title = 'Easy'`,
      `update public.coursework set due_at = now()`,
      `delete from public.coursework`,
      `insert into public.coursework (user_id, source_id, kind, title, due_at) values ('${moss.id}', 'x', 'test', 'Mine', now())`,
      `insert into public.coursework_sync (user_id, enabled) values ('${moss.id}', true)`,
      `update public.coursework_sync set enabled = true`,
      `update public.coursework_sync set hidden = '{}'`,
      `update public.coursework_sync set schedule_new = false`,
      `delete from public.coursework_sync`,
    ]) {
      await expect(query(db, moss.id, sql), sql).rejects.toThrow(/permission denied/);
    }
  });

  it('does not let someone else tick it', async () => {
    await sync([item('1')]);
    await query(db, other.id, `update public.coursework set done_at = now()`);
    expect(await db.admin(`select done_at from public.coursework`)).toEqual([{ done_at: null }]);
  });

  it('keeps the server’s functions away from students', async () => {
    for (const reader of [moss.id, null]) {
      await expect(query(db, reader, `select public.replace_coursework($1, '[]'::jsonb)`, [moss.id])).rejects.toThrow(/permission denied/);
      await expect(query(db, reader, `select public.mark_coursework_sync($1, 'error')`, [moss.id])).rejects.toThrow(/permission denied/);
    }
    await expect(query(db, null, `select public.disconnect_coursework()`)).rejects.toThrow(/permission denied/);
    await expect(query(db, null, `select public.connect_coursework()`)).rejects.toThrow(/permission denied/);
  });
});

describe('a sync', () => {
  it('keeps what is done, moves a moved date, and removes a cancelled test', async () => {
    expect(await sync([item('1'), item('2'), item('3')])).toBe(3);
    await query(db, moss.id, `update public.coursework set done_at = now() where source_id = 'lea:1'`);

    const moved = inDays(9);
    await sync([item('1', { due_at: moved, title: '  Test 1, moved ' }), item('3')]);

    const rows = await db.admin<{ title: string; due_at: Date; done: boolean }>(
      `select title, due_at, done_at is not null as done from public.coursework order by source_id`,
    );
    expect(rows).toEqual([
      { title: 'Test 1, moved', due_at: new Date(moved), done: true },
      { title: 'Test 3', due_at: expect.any(Date), done: false },
    ]);
  });

  it('never lets an empty list wipe a full one', async () => {
    await sync([item('1')]);
    expect(await sync([])).toBe(0);
    expect(await titles()).toEqual(['Test 1']);
  });

  it('leaves a past test alone, and clears what is over a month old', async () => {
    await sync([item('past', { due_at: inDays(-3) }), item('old', { due_at: inDays(-31) })]);
    await sync([item('new')]);
    expect(await titles()).toEqual(['Test new', 'Test past']);
  });

  it('takes the same item twice without failing', async () => {
    expect(await sync([item('1'), item('1')])).toBe(1);
  });

  it('is all or nothing', async () => {
    await sync([item('1')]);
    await expect(sync([item('2'), item('3', { title: '   ' })])).rejects.toThrow(/coursework_title_check/);
    await expect(sync([item('2', { kind: 'exam' })])).rejects.toThrow(/coursework_kind_check/);
    await expect(sync({ not: 'a list' })).rejects.toThrow(/coursework_bad_items/);
    expect(await titles()).toEqual(['Test 1']);
  });

  it('says how it went', async () => {
    await sync([item('1')]);
    expect(await state()).toMatchObject({ status: 'ok', last_ok_at: expect.any(Date), last_try_at: expect.any(Date) });
    await db.admin(`update public.coursework_sync set last_ok_at = '2026-01-01', last_try_at = '2026-01-01'`);
    await mark('error');
    const after = await state();
    expect(after).toMatchObject({ status: 'error', last_ok_at: new Date('2026-01-01T00:00:00Z') });
    expect((after.last_try_at as Date).getUTCFullYear()).toBeGreaterThan(2025);
    expect(await titles()).toEqual(['Test 1']);
    for (const bad of ['ok', 'needs_login']) await expect(mark(bad)).rejects.toThrow(/coursework_bad_status/);
  });

  it('is refused for a student who does not have it', async () => {
    await expect(sync([item('1')], other)).rejects.toThrow(/coursework_not_enabled/);
    await expect(mark('error', other)).rejects.toThrow(/coursework_not_enabled/);
  });
});

describe('what to show', () => {
  const extra = (kind: string, id = kind) => item(id, { source_id: `${kind}:${id}`, kind, title: `The ${id}`, course_name: null, course_code: null, section: null });
  const show = (what: string | null, on: boolean, user: string | null = moss.id) => query(db, user, `select public.show_coursework($1, $2)`, [what, on]);
  const hidden = async () => (await db.admin<{ hidden: string[] }>(`select hidden from public.coursework_sync where user_id = $1`, [moss.id]))[0].hidden.sort();
  const all = [item('1'), extra('event'), extra('calendar')];

  it('starts without community events, and keeps everything whatever is switched off', async () => {
    expect(await hidden()).toEqual(['event']);
    expect(await sync(all)).toBe(3);
    const everything = ['Test 1', 'The calendar', 'The event'];
    expect(await titles()).toEqual(everything);
    for (const kind of ['event', 'calendar']) {
      await show(kind, false);
      expect(await titles()).toEqual(everything);
      expect(await sync(all)).toBe(3);
      expect(await titles()).toEqual(everything);
      await show(kind, true);
      expect(await titles()).toEqual(everything);
    }
    expect(await hidden()).toEqual([]);
  });

  it('lets a calendar line of last week be renamed, instead of there twice', async () => {
    const past = (id: string) => ({ ...extra('calendar', id), due_at: inDays(-7) });
    await sync([past('old name'), extra('calendar', 'ahead')]);
    await sync([past('new name'), extra('calendar', 'ahead')]);
    expect(await titles()).toEqual(['The ahead', 'The new name']);
  });

  it('keeps tests, assignments and homework that are only hidden', async () => {
    await sync([item('1'), item('2', { kind: 'assignment' })]);
    for (const what of ['test', 'assignment', 'homework', 'homework']) await show(what, false);
    expect(await hidden()).toEqual(['assignment', 'event', 'homework', 'test']);
    expect(await sync([item('1'), item('2', { kind: 'assignment' })])).toBe(2);
    expect(await titles()).toEqual(['Test 1', 'Test 2']);
    await show('test', true);
    expect(await hidden()).toEqual(['assignment', 'event', 'homework']);
  });

  it('one sort coming back empty takes no other with it, and a test may become an assignment', async () => {
    for (const kind of ['event', 'calendar']) await show(kind, true);
    await sync([item('1'), item('2'), extra('event', 'a'), extra('event', 'b'), extra('calendar')]);
    await sync([extra('event', 'a')]);
    expect(await titles()).toEqual(['Test 1', 'Test 2', 'The a', 'The calendar']);
    await sync([item('3', { kind: 'assignment' })]);
    expect(await titles()).toEqual(['Test 3', 'The a', 'The calendar']);
  });

  it('is the student’s own choice, only when they have this, and starts over after leaving', async () => {
    await expect(show('event', true, other.id)).rejects.toThrow(/coursework_not_enabled/);
    await expect(show('event', true, null)).rejects.toThrow(/permission denied/);
    for (const what of ['grade', 'class', null]) await expect(show(what, true)).rejects.toThrow(/coursework_bad_kind/);
    await show('event', true);
    await show('test', false);
    await query(db, moss.id, `select public.disconnect_coursework()`);
    expect(await hidden()).toEqual(['event']);
  });
});

describe('what the app’s calendar already says', () => {
  const calendar = (title: string, day: string) => item(title, { source_id: `calendar:${title}`, kind: 'calendar', title, course_name: null, course_code: null, section: null, due_at: `${day}T17:00:00Z`, all_day: true });
  // Made up, and always ahead of today.
  const year = new Date().getUTCFullYear() + 1;
  const on = (monthDay: string) => `${year}-${monthDay}`;
  beforeEach(async () => {
    await db.admin(`delete from public.school_terms where school = 'zz'`);
    await db.admin(`delete from public.school_days where school = 'zz'`);
    await db.admin(`insert into public.school_terms (school, term, name, first_day, last_day) values ('zz', 'one', 'One', $1, $2)`, [on('01-20'), on('05-14')]);
    await db.admin(`insert into public.school_days (school, day, reason) values ('zz', $1, 'Study break')`, [on('03-08')]);
  });
  const all = () => [
    calendar('Study week', on('03-08')), calendar('First day of classes', on('01-20')), calendar('Holiday: closed', on('06-24')),
    calendar('Last day to drop', on('03-08')), calendar('Open house', on('02-02')), calendar('Holiday: something new', on('02-15')),
  ];

  it('is not kept twice, and a deadline always is', async () => {
    await db.admin(`update public.profiles set school = 'zz' where id = $1`, [moss.id]);
    await sync([...all(), item('1')]);
    expect(await titles()).toEqual(['Holiday: something new', 'Last day to drop', 'Open house', 'Test 1']);
  });

  it('is nothing for a college the app has no dates of', async () => {
    await db.admin(`update public.profiles set school = null where id = $1`, [moss.id]);
    await sync(all());
    expect(await titles()).toHaveLength(6);
  });
});

describe('the class schedule', () => {
  const schedule = (name: string) => ({ term: '20271', missed: 0, classes: [{ name, days: [1], startMinute: 480, endMinute: 600 }] });
  const withSchedule = (what: unknown, user = moss) =>
    asServer(() => db.admin(`select public.replace_coursework($1, '[]'::jsonb, $2::jsonb)`, [user.id, what === null ? null : JSON.stringify(what)]));
  const seen = async (reader = moss) => (await query<{ schedule: unknown; schedule_new: boolean }>(db, reader.id, `select schedule, schedule_new from public.coursework_sync`))[0];
  const checked = (user: string | null = moss.id) => query(db, user, `select public.schedule_checked()`);

  it('is offered until the student has looked, and again only when it changed', async () => {
    expect(await seen()).toEqual({ schedule: null, schedule_new: false });
    await withSchedule(schedule('Calculus'));
    expect(await seen()).toEqual({ schedule: schedule('Calculus'), schedule_new: true });
    // Not looked at yet: a read without one, or the same one, changes nothing.
    await withSchedule(null);
    await withSchedule(schedule('Calculus'));
    expect(await seen()).toMatchObject({ schedule_new: true });
    await checked();
    await withSchedule(schedule('Calculus'));
    expect(await seen()).toEqual({ schedule: schedule('Calculus'), schedule_new: false });
    await withSchedule(schedule('Chemistry'));
    expect(await seen()).toEqual({ schedule: schedule('Chemistry'), schedule_new: true });
  });

  it('never touches the student’s own classes', async () => {
    await query(db, moss.id, `select public.replace_schedule('[{"name":"By hand","days":[2],"start_minute":600,"end_minute":660,"color":"sky"}]'::jsonb)`);
    await withSchedule(schedule('Calculus'));
    expect(await query(db, moss.id, `select name from public.classes where user_id = $1`, [moss.id])).toEqual([{ name: 'By hand' }]);
  });

  it('is only the student’s, is refused when it is no schedule, and goes when they leave', async () => {
    await withSchedule(schedule('Calculus'));
    expect(await query(db, other.id, `select schedule from public.coursework_sync`)).toEqual([]);
    await checked(other.id);
    expect(await seen()).toMatchObject({ schedule_new: true });
    await expect(checked(null)).rejects.toThrow(/permission denied/);
    await expect(query(db, moss.id, `update public.coursework_sync set schedule = null`)).rejects.toThrow(/permission denied/);
    await expect(withSchedule({ classes: 'none' })).rejects.toThrow(/coursework_bad_schedule/);
    await query(db, moss.id, `select public.disconnect_coursework()`);
    expect(await seen()).toEqual({ schedule: null, schedule_new: false });
  });
});

describe('the made-up demo data', () => {
  const seed = (username: string) => db.admin(readFileSync('scripts/seed-coursework.sql', 'utf8').replace("'CHANGE-ME'", `'${username}'`));

  it('fills a test account, and can be run again', async () => {
    await seed(other.username);
    await seed(other.username);
    expect(await titles(other.id)).toHaveLength(7);
    expect(await titles()).toEqual([]);
  });

  it('refuses the real account and an unknown one', async () => {
    await expect(seed('moss')).rejects.toThrow(/real account/);
    await expect(seed('CHANGE-ME')).rejects.toThrow(/No account called/);
  });
});

describe('leaving', () => {
  it('disconnecting clears it, keeps other students’, and refuses the next sync', async () => {
    await db.admin(`insert into public.coursework_sync (user_id, enabled) values ($1, true)`, [other.id]);
    await sync([item('1')]);
    await sync([item('2')], other);
    await query(db, moss.id, `select public.disconnect_coursework()`);
    expect(await titles()).toEqual([]);
    expect(await titles(other.id)).toEqual(['Test 2']);
    expect(await state()).toMatchObject({ enabled: false });
    await expect(sync([item('1')])).rejects.toThrow(/coursework_not_enabled/);
  });

  it('can be undone by the student, as new, and a login fills it again', async () => {
    await sync([item('1')]);
    await query(db, moss.id, `select public.show_coursework('homework', false)`);
    await query(db, moss.id, `select public.disconnect_coursework()`);
    await query(db, moss.id, `select public.connect_coursework()`);
    expect(await state()).toEqual({ enabled: true, status: 'ok', last_ok_at: null, last_try_at: null });
    expect(await titles()).toEqual([]);
    await sync([item('2')]);
    expect(await titles()).toEqual(['Test 2']);
  });

  it('connecting while connected changes nothing', async () => {
    await sync([item('1')]);
    await query(db, moss.id, `select public.show_coursework('homework', false)`);
    const all = () => db.admin(`select * from public.coursework_sync`);
    const before = await all();
    await query(db, moss.id, `select public.connect_coursework()`);
    expect(await all()).toEqual(before);
    expect(await titles()).toEqual(['Test 1']);
  });

  it('gives it to nobody who was not given it, and touches nobody else', async () => {
    await query(db, moss.id, `select public.disconnect_coursework()`);
    await expect(query(db, other.id, `select public.connect_coursework()`)).rejects.toThrow(/coursework_not_enabled/);
    expect(await db.admin(`select user_id, enabled from public.coursework_sync`)).toEqual([{ user_id: moss.id, enabled: false }]);
  });

  it('deleting the account removes everything', async () => {
    const leaving = await db.createUser('cw_bye');
    await db.admin(`insert into public.coursework_sync (user_id, enabled) values ($1, true)`, [leaving.id]);
    await sync([item('1')], leaving);
    await query(db, leaving.id, `select public.delete_account()`);
    expect(await db.admin(`select 1 from public.coursework where user_id = $1`, [leaving.id])).toEqual([]);
    expect(await db.admin(`select 1 from public.coursework_sync where user_id = $1`, [leaving.id])).toEqual([]);
  });
});

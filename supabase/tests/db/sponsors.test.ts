// supabase/tests/db/sponsors.test.ts
//
// Migrations 0022 and 0024: who can see and write sponsors, what counts as a
// view, and the numbers a sponsor is sent.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, query, type TestDb, type TestUser } from './harness';

let db: TestDb;
let student: TestUser;
let other: TestUser;

beforeAll(async () => {
  db = await createTestDb();
  student = await db.createUser('sp_a');
  other = await db.createUser('sp_b');
}, 120_000);
afterAll(() => db?.close());
beforeEach(() => db.admin(`delete from public.sponsors where name <> 'Demo Café'`));

type Fields = Record<string, string | boolean | null>;

/** A live café at Vanier, unless told otherwise. Returns its id. */
async function addSponsor(over: Fields = {}, sql = db.admin): Promise<string> {
  const row: Fields = {
    name: 'Corner Cafe',
    category: 'cafe',
    campus: 'vanier',
    logo_url: '/sponsors/corner.png',
    link_url: 'https://corner.example',
    address: '1 Main Street',
    active: true,
    ...over,
  };
  const columns = Object.keys(row);
  const [{ id }] = await sql<{ id: string }>(
    `insert into public.sponsors (${columns.join(', ')}) values (${columns.map((_, i) => `$${i + 1}`).join(', ')}) returning id`,
    Object.values(row),
  );
  return id;
}

const visibleTo = async (user: TestUser | null) =>
  (await query<{ name: string }>(db, user?.id ?? null, `select name from public.sponsors order by name`)).map((r) => r.name);

const record = (user: TestUser, sponsorId: string, type: string, as = user) =>
  query(db, as.id, `insert into public.sponsor_events (sponsor_id, user_id, event_type) values ($1, $2, $3)`, [
    sponsorId,
    user.id,
    type,
  ]);

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' }).format(new Date());

const stats = async (sponsorId: string, month: string) =>
  (await db.admin<{ views: number; clicks: number }>(`select views::int, clicks::int from public.sponsor_monthly_stats($1, $2)`, [sponsorId, month]))[0];

describe('sponsors', () => {
  it('shows students the live ones only, and nothing to anyone signed out', async () => {
    await addSponsor({ name: 'Live' });
    await addSponsor({ name: 'Paused', active: false });
    await addSponsor({ name: 'Next month', category: 'tutoring', starts_at: '2999-01-01' });
    await addSponsor({ name: 'Over', category: 'gym', starts_at: '2020-01-01', ends_at: '2020-02-01' });
    await addSponsor({ name: 'Still going', category: 'food', starts_at: '2020-01-01', ends_at: '2999-01-01' });

    expect(await visibleTo(student)).toEqual(['Live', 'Still going']);
    expect(await visibleTo(null)).toEqual([]);
  });

  it('can only be written by the service role', async () => {
    const id = await addSponsor();
    for (const sql of [
      `insert into public.sponsors (name, category, campus, logo_url, link_url, address) values ('Mine', 'mine', 'vanier', '/a.png', 'https://a.example', 'x')`,
      `update public.sponsors set name = 'Mine' where id = '${id}'`,
      `delete from public.sponsors where id = '${id}'`,
    ]) {
      await expect(query(db, student.id, sql)).rejects.toThrow(/permission denied/);
    }

    await db.admin(`set role service_role`);
    try {
      const added = await addSponsor({ name: 'By the server', category: 'gym' });
      await db.admin(`update public.sponsors set active = false where id = $1`, [added]);
      await db.admin(`delete from public.sponsors where id = $1`, [added]);
    } finally {
      await db.admin(`reset role`);
    }
  });

  it('lets several share a category on one campus', async () => {
    await addSponsor({ name: 'One' });
    await addSponsor({ name: 'Two' });
    await addSponsor({ name: 'Three', priority: true });
    expect(await visibleTo(student)).toEqual(['One', 'Three', 'Two']);
  });

  it('gives nobody priority unless we say so, and lets students read it but not set it', async () => {
    const id = await addSponsor();
    const priority = async () => (await query<{ priority: boolean }>(db, student.id, `select priority from public.sponsors where id = $1`, [id]))[0];
    expect(await priority()).toEqual({ priority: false });
    await expect(query(db, student.id, `update public.sponsors set priority = true where id = $1`, [id])).rejects.toThrow(/permission denied/);
    await db.admin(`update public.sponsors set priority = true where id = $1`, [id]);
    expect(await priority()).toEqual({ priority: true });
  });

  it.each([
    ['a category two spellings could split', { category: 'Café' }, /plain_lowercase/],
    ['a third campus', { campus: 'john-abbott' }, /sponsors_campus/],
    ['a link that runs code', { link_url: 'javascript:alert(1)' }, /sponsors_link_url/],
    ['a logo on the sponsor’s own server', { logo_url: 'https://corner.example/logo.png' }, /logo_hosted_by_us/],
    ['a logo on somebody else’s server', { logo_url: '//corner.example/logo.png' }, /logo_hosted_by_us/],
    ['an end before the start', { starts_at: '2027-02-01', ends_at: '2027-01-01' }, /sponsors_dates/],
  ])('refuses %s', async (_, over, message) => {
    await expect(addSponsor(over)).rejects.toThrow(message);
  });

  it('takes a logo from our own storage', async () => {
    await addSponsor({ logo_url: 'https://abcdefgh.supabase.co/storage/v1/object/public/logos/corner.png' });
  });

  it('comes with a demo that is off until somebody switches it on', async () => {
    expect(await visibleTo(student)).toEqual([]);
    await db.admin(`update public.sponsors set active = true where name = 'Demo Café'`);
    expect(await visibleTo(student)).toEqual(['Demo Café']);
    await db.admin(`update public.sponsors set active = false where name = 'Demo Café'`);
  });
});

describe('sponsor_events', () => {
  it('lets a student record their own, and nobody read any', async () => {
    const id = await addSponsor();
    await record(student, id, 'view');
    await record(student, id, 'click');
    await expect(record(student, id, 'view', other)).rejects.toThrow(/row-level security/);
    await expect(record(student, id, 'purchase')).rejects.toThrow(/event_type_check/);
    for (const reader of [student.id, other.id, null]) {
      await expect(query(db, reader, `select * from public.sponsor_events`)).rejects.toThrow(/permission denied/);
    }
    await expect(query(db, null, `insert into public.sponsor_events (sponsor_id, event_type) values ($1, 'view')`, [id])).rejects.toThrow(
      /permission denied/,
    );
  });

  it('counts one view a day per student, and every click', async () => {
    const id = await addSponsor();
    await record(student, id, 'view');
    await expect(record(student, id, 'view')).rejects.toThrow(/sponsor_events_one_view_a_day/);
    await record(other, id, 'view');
    await record(student, id, 'click');
    await record(student, id, 'click');
    expect(await stats(id, today())).toEqual({ views: 2, clicks: 2 });
  });

  it('does not let a student choose the time, or count for a paused sponsor', async () => {
    const live = await addSponsor();
    const paused = await addSponsor({ name: 'Paused', active: false });
    await expect(
      query(db, student.id, `insert into public.sponsor_events (sponsor_id, user_id, event_type, created_at) values ($1, $2, 'view', '2020-01-01')`, [
        live,
        student.id,
      ]),
    ).rejects.toThrow(/permission denied/);
    await expect(record(student, paused, 'view')).rejects.toThrow(/row-level security/);
  });

  it('starts the day at midnight in Montreal, not in UTC', async () => {
    const id = await addSponsor();
    const at = (time: string) =>
      db.admin(`insert into public.sponsor_events (sponsor_id, user_id, event_type, created_at) values ($1, $2, 'view', $3)`, [id, student.id, time]);
    await at('2027-01-20 23:00 America/Toronto');
    await at('2027-01-21 01:00 America/Toronto');
    // 8 PM and 11 PM in Montreal: two UTC days, one evening.
    await at('2027-01-22 20:00 America/Toronto');
    await expect(at('2027-01-22 23:00 America/Toronto')).rejects.toThrow(/one_view_a_day/);
  });
});

describe('sponsor_monthly_stats', () => {
  it('counts the month as Montreal lived it', async () => {
    const id = await addSponsor();
    for (const [time, type] of [
      ['2026-12-31 23:59 America/Toronto', 'view'],
      ['2027-01-01 00:00 America/Toronto', 'view'],
      ['2027-01-31 23:59 America/Toronto', 'view'],
      ['2027-01-31 23:59 America/Toronto', 'click'],
      ['2027-02-01 00:00 America/Toronto', 'click'],
    ]) {
      await db.admin(`insert into public.sponsor_events (sponsor_id, user_id, event_type, created_at) values ($1, $2, $3, $4)`, [
        id,
        student.id,
        type,
        time,
      ]);
    }
    expect(await stats(id, '2026-12-15')).toEqual({ views: 1, clicks: 0 });
    expect(await stats(id, '2027-01-01')).toEqual({ views: 2, clicks: 1 });
    expect(await stats(id, '2027-01-31')).toEqual({ views: 2, clicks: 1 });
    expect(await stats(id, '2027-02-01')).toEqual({ views: 0, clicks: 1 });
    expect(await stats(id, '2027-03-01')).toEqual({ views: 0, clicks: 0 });
  });

  it('keeps two cafés on the same campus apart', async () => {
    const [one, two] = [await addSponsor({ name: 'One', priority: true }), await addSponsor({ name: 'Two' })];
    // The same student on the same day: a view each, because it is per sponsor.
    for (const id of [one, two]) await record(student, id, 'view');
    await record(other, one, 'view');
    await record(student, two, 'click');
    expect(await stats(one, today())).toEqual({ views: 2, clicks: 0 });
    expect(await stats(two, today())).toEqual({ views: 1, clicks: 1 });
  });

  it('keeps its numbers when a student deletes their account', async () => {
    const id = await addSponsor();
    const leaving = await db.createUser('sp_bye');
    await record(leaving, id, 'view');
    await record(leaving, id, 'click');
    await query(db, leaving.id, `select public.delete_account()`);
    expect(await stats(id, today())).toEqual({ views: 1, clicks: 1 });
    expect(await db.admin(`select user_id from public.sponsor_events where sponsor_id = $1`, [id])).toEqual([{ user_id: null }, { user_id: null }]);
  });

  it('is closed to students', async () => {
    const id = await addSponsor();
    for (const reader of [student.id, null]) {
      await expect(query(db, reader, `select * from public.sponsor_monthly_stats($1, '2027-01-01')`, [id])).rejects.toThrow(/permission denied/);
    }
  });
});

describe('SPONSORS.md', () => {
  it('only holds commands that run', async () => {
    const guide = readFileSync(join(__dirname, '../../../SPONSORS.md'), 'utf8').replaceAll('\r\n', '\n');
    const blocks = [...guide.matchAll(/```sql\n([\s\S]*?)```/g)].map((match) => match[1]);
    const run = async (block: string) => {
      for (const statement of block.split(/;\s*(?:--.*)?\n/).filter((part) => part.trim())) await db.admin(statement);
    };
    const [add, priority, pause, remove, everyone, one, demo] = blocks;
    expect(blocks).toHaveLength(7);

    await run(add);
    const [corner] = await db.admin(`select active, priority, starts_at, ends_at from public.sponsors where name = 'Corner Cafe'`);
    expect(corner).toEqual({
      active: true,
      priority: false,
      starts_at: new Date('2027-01-19T05:00:00Z'),
      ends_at: new Date('2027-05-15T04:00:00Z'),
    });
    const [on] = priority.split('\n');
    await db.admin(on);
    expect(await db.admin(`select priority from public.sponsors where name = 'Corner Cafe'`)).toEqual([{ priority: true }]);
    await run(priority);
    expect(await db.admin(`select priority from public.sponsors where name = 'Corner Cafe'`)).toEqual([{ priority: false }]);
    await run(pause);
    expect(await db.admin(everyone)).toEqual([
      { name: 'Corner Cafe', campus: 'vanier', views: 0, clicks: 0 },
      { name: 'Demo Café', campus: 'vanier', views: 0, clicks: 0 },
    ]);
    expect(await db.admin(one)).toEqual([{ views: 0, clicks: 0 }]);
    await run(remove);
    expect(await db.admin(`select 1 from public.sponsors where name = 'Corner Cafe'`)).toEqual([]);
    await run(demo);
    expect(await db.admin(`select active from public.sponsors where name = 'Demo Café'`)).toEqual([{ active: false }]);
  });
});

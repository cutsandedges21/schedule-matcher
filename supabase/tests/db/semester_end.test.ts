// supabase/tests/db/semester_end.test.ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDb, query, type TestDb, type TestUser } from './harness';
import { addMember, createSpace } from './fixtures';

let db: TestDb;
beforeAll(async () => {
  db = await createTestDb();
}, 60_000);
afterAll(() => db.close());

/** A student with class every weekday from 10 to 12, last saved at `at`. */
async function student(school: string | null, at: string): Promise<TestUser> {
  const user = await db.createUser('sem');
  await db.admin(`update public.profiles set school = $2 where id = $1`, [user.id, school]);
  await db.admin(
    `insert into public.classes (user_id, name, days, start_minute, end_minute, color, created_at)
     values ($1, 'Chem', '{1,2,3,4,5}', 600, 720, 'indigo', $2)`,
    [user.id, at]
  );
  return user;
}
const FALL = '2026-09-01T12:00:00-04:00';
const WINTER = '2027-01-09T12:00:00-05:00';

async function isOld(user: TestUser, date: string) {
  const [row] = await db.admin<{ old: boolean }>(`select private.schedule_is_old($1, $2) as old`, [user.id, date]);
  return row.old;
}
async function conflict(user: TestUser, date: string) {
  const [row] = await db.admin<{ hit: string | null }>(
    `select private.first_conflict($1, $2::timestamptz, $3::timestamptz) as hit`,
    [user.id, `${date} 10:30 America/Toronto`, `${date} 11:30 America/Toronto`]
  );
  return row.hit;
}

describe('the day new classes show', () => {
  it('is the last day of registration at each college', async () => {
    const rows = await db.admin<{ school: string; d: string }>(
      `select school, show_from::text as d from public.school_terms where show_from is not null order by school`
    );
    expect(rows).toEqual([{ school: 'dawson', d: '2027-01-18' }, { school: 'vanier', d: '2027-01-15' }]);
  });
});

describe('a finished semester’s classes', () => {
  it('are old from the day after the last day of classes', async () => {
    const vanier = await student('vanier', FALL);
    expect(await isOld(vanier, '2026-12-10')).toBe(false);
    expect(await isOld(vanier, '2026-12-11')).toBe(true);
    expect(await isOld(await student('dawson', FALL), '2026-12-10')).toBe(true);
    expect(await isOld(await student(null, FALL), '2026-12-31')).toBe(true);
    expect(await isOld(await student('vanier', WINTER), '2027-02-02')).toBe(false);
  });

  it('never clash with a plan again, and new ones do', async () => {
    const old = await student('vanier', FALL);
    expect(await conflict(old, '2026-12-08')).toBe('Chem');
    expect(await conflict(old, '2026-12-15')).toBeNull();
    expect(await conflict(old, '2027-02-02')).toBeNull();
    expect(await conflict(await student('vanier', WINTER), '2027-02-02')).toBe('Chem');
  });

  it('stay while the student’s own dates say so', async () => {
    const user = await student('john-abbott', FALL);
    await query(
      db, user.id,
      `insert into public.class_term_settings (user_id, first_day, last_day) values ($1, '2026-08-25', '2026-12-18')`,
      [user.id]
    );
    expect(await isOld(user, '2026-12-16')).toBe(false);
    expect(await conflict(user, '2026-12-16')).toBe('Chem');
    expect(await isOld(user, '2026-12-19')).toBe(true);
  });
});

describe('Find a time', () => {
  /** The server only searches from today on, so the terms move around today instead. */
  it('knows a break, and does not guess past it with old classes', async () => {
    await db.admin(`delete from public.school_terms`);
    await db.admin(`
      insert into public.school_terms (school, term, name, first_day, last_day)
      select s, 'a', 'Before', current_date - 100, current_date - 10 from unnest(array['dawson','vanier']) s
      union all
      select s, 'b', 'After', current_date + 20, current_date + 110 from unnest(array['dawson','vanier']) s`);
    const long = new Date(Date.now() - 50 * 86_400_000).toISOString();
    const owner = await student('vanier', long);
    const fresh = await student('dawson', new Date().toISOString());
    const spaceId = await createSpace(db, owner);
    await addMember(db, spaceId, owner, fresh);
    const ask = async (from: number, to: number) => {
      const [{ a }] = await query<{ a: { members: { user_id: string; has_schedule: boolean; classes: unknown[] }[] } }>(
        db, owner.id,
        `select public.space_availability($1, now() + make_interval(days => $2), now() + make_interval(days => $3)) as a`,
        [spaceId, from, to]
      );
      return Object.fromEntries(a.members.map((m) => [m.user_id === owner.id ? 'old' : 'fresh', [m.has_schedule, m.classes.length]]));
    };
    expect(await ask(1, 8)).toEqual({ old: [true, 0], fresh: [true, 1] });
    expect(await ask(30, 37)).toEqual({ old: [false, 0], fresh: [true, 1] });
    expect(await ask(15, 29)).toEqual({ old: [false, 0], fresh: [true, 1] });
  });
});

// supabase/tests/db/term_dates.test.ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDb, query, type TestDb, type TestUser } from './harness';
import { addMember, createSpace } from './fixtures';

let db: TestDb;
beforeAll(async () => {
  db = await createTestDb();
}, 60_000);
afterAll(() => db.close());

async function student(school: string | null): Promise<TestUser> {
  const user = await db.createUser('term');
  await db.admin(`update public.profiles set school = $2 where id = $1`, [user.id, school]);
  return user;
}

async function days(user: TestUser, from: string, to: string) {
  return query<{ day: string; weekday: number | null; reason: string }>(
    db,
    user.id,
    `select day::text as day, weekday, reason from public.my_class_days($1, $2) order by day`,
    [from, to]
  );
}

/** Which weekday's classes run, the way first_conflict asks. */
async function weekdayOn(user: TestUser, date: string) {
  const [row] = await db.admin<{ w: number | null }>(`select private.class_weekday($1, $2) as w`, [user.id, date]);
  return row.w;
}

describe('college calendars', () => {
  it('turns classes off between terms and back on the first day', async () => {
    const user = await student('dawson');
    expect(await weekdayOn(user, '2026-12-09')).toBe(3); // last day of fall, a Wednesday
    expect(await weekdayOn(user, '2026-12-10')).toBeNull();
    expect(await weekdayOn(user, '2027-01-19')).toBeNull();
    expect(await weekdayOn(user, '2027-01-20')).toBe(3);
    expect((await days(user, '2027-01-04', '2027-01-04'))[0].reason).toBe('Winter break');
  });

  it('names each day off, and runs the swapped weekday', async () => {
    const user = await student('dawson');
    const march = await days(user, '2027-03-01', '2027-03-31');
    expect(march.filter((d) => d.reason === 'Study break')).toHaveLength(5);
    expect(march.find((d) => d.day === '2027-03-26')).toMatchObject({ weekday: null, reason: 'Good Friday' });
    // Thursday March 25 runs Friday's classes.
    expect(await weekdayOn(user, '2027-03-25')).toBe(5);
  });

  it('goes back to busy past the last known break, never free by default', async () => {
    const dawson = await student('dawson');
    expect(await weekdayOn(dawson, '2027-06-15')).toBeNull();
    expect(await weekdayOn(dawson, '2027-09-07')).toBe(2);
  });

  it('keeps the two colleges apart', async () => {
    const vanier = await student('vanier');
    const dawson = await student('dawson');
    // Tuesday January 19: Vanier is back, Dawson starts the next day.
    expect(await weekdayOn(vanier, '2027-01-19')).toBe(2);
    expect(await weekdayOn(dawson, '2027-01-19')).toBeNull();
    // Study breaks are a week apart, so the two are never both off in March.
    expect(await weekdayOn(vanier, '2027-03-10')).toBeNull();
    expect(await weekdayOn(dawson, '2027-03-10')).toBe(3);
    // Thursday March 25: Vanier runs Monday, Dawson runs Friday.
    expect(await weekdayOn(vanier, '2027-03-25')).toBe(1);
    expect(await weekdayOn(vanier, '2027-05-14')).toBe(5);
    expect(await weekdayOn(vanier, '2027-05-17')).toBeNull();
  });

  it('goes by what both colleges agree on for any other student', async () => {
    for (const school of [null, 'john-abbott']) {
      const user = await student(school);
      expect(await weekdayOn(user, '2026-12-10')).toBe(4); // Vanier's last day
      expect(await weekdayOn(user, '2026-12-11')).toBeNull();
      expect(await weekdayOn(user, '2027-01-18')).toBeNull();
      expect(await weekdayOn(user, '2027-01-19')).toBe(2); // Vanier is back
      expect(await weekdayOn(user, '2027-03-10')).toBe(3); // only Vanier is off
      expect(await weekdayOn(user, '2027-03-25')).toBe(4); // each swaps differently
      expect((await days(user, '2027-03-26', '2027-03-26'))[0].reason).toBe('Good Friday');
    }
  });
});

describe('a student’s own dates', () => {
  it('replace the college’s, and expire', async () => {
    const user = await student('dawson');
    await query(
      db, user.id,
      `insert into public.class_term_settings (user_id, first_day, last_day) values ($1, '2027-02-01', '2027-04-30')`,
      [user.id]
    );
    expect(await weekdayOn(user, '2027-01-25')).toBeNull(); // Dawson has started; they have not
    expect(await weekdayOn(user, '2027-02-01')).toBe(1);
    expect(await weekdayOn(user, '2027-05-03')).toBeNull();
    expect(await weekdayOn(user, '2027-03-15')).toBeNull(); // days off still apply
    expect(await weekdayOn(user, '2027-09-07')).toBe(2); // months later they no longer do
  });

  it('the break switch turns classes off until its date', async () => {
    const user = await student(null);
    await query(db, user.id, `insert into public.class_term_settings (user_id, back_on) values ($1, '2027-02-08')`, [user.id]);
    expect(await weekdayOn(user, '2027-02-05')).toBeNull();
    expect(await weekdayOn(user, '2027-02-08')).toBe(1);
  });

  it('are private, and the college tables are read-only', async () => {
    const owner = await student('dawson');
    const other = await student('dawson');
    await query(db, owner.id, `insert into public.class_term_settings (user_id, back_on) values ($1, '2027-01-18')`, [owner.id]);
    expect(await query(db, other.id, `select * from public.class_term_settings where user_id = $1`, [owner.id])).toEqual([]);
    await expect(
      query(db, other.id, `insert into public.school_days (school, day, reason) values ('dawson', '2027-02-02', 'nope')`)
    ).rejects.toThrow();
    await expect(query(db, null, `select * from public.my_class_days('2027-01-01', '2027-01-02')`)).rejects.toThrow();
  });
});

describe('space_availability', () => {
  it('sends the dates that differ, without the reason', async () => {
    const owner = await db.createUser('term_own');
    const member = await db.createUser('term_mem');
    const spaceId = await createSpace(db, owner);
    await addMember(db, spaceId, owner, member);
    await query(
      db, member.id,
      `insert into public.class_term_settings (user_id, back_on) values ($1, (now() at time zone 'UTC')::date + 3)`,
      [member.id]
    );
    const [{ a }] = await query<{ a: { members: { user_id: string; class_days: Record<string, unknown>[] }[] } }>(
      db, owner.id,
      `select public.space_availability($1, now(), now() + interval '7 days') as a`,
      [spaceId]
    );
    const row = a.members.find((m) => m.user_id === member.id)!;
    expect(row.class_days.length).toBeGreaterThanOrEqual(3);
    for (const day of row.class_days) expect(Object.keys(day).sort()).toEqual(['date', 'weekday']);
    expect(row.class_days.every((d) => d.weekday === null)).toBe(true);
  });
});

describe('invites', () => {
  it('let plain members invite in a new space', async () => {
    const owner = await db.createUser('inv_own');
    const member = await db.createUser('inv_mem');
    const spaceId = await createSpace(db, owner);
    await addMember(db, spaceId, owner, member);
    const rows = await query(db, member.id, `select code from public.create_space_invite($1, 24, null)`, [spaceId]);
    expect(rows).toHaveLength(1);
  });
});

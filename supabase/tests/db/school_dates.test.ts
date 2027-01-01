// supabase/tests/db/school_dates.test.ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDb, query, type TestDb, type TestUser } from './harness';

let db: TestDb;
let student: TestUser;
beforeAll(async () => {
  db = await createTestDb();
  student = await db.createUser('dates');
}, 60_000);
afterAll(() => db.close());

type Row = {
  school: string;
  first_day: string;
  last_day: string;
  title: string;
  note: string | null;
  exams: boolean;
};
const read = (userId: string | null) =>
  query<Row>(
    db,
    userId,
    `select school, first_day::text, last_day::text, title, note, exams from public.school_dates order by school, first_day, title`
  );

/** Monday is 1. */
const weekday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
function days(row: Row): string[] {
  const list: string[] = [];
  for (let t = Date.parse(`${row.first_day}T12:00:00Z`); t <= Date.parse(`${row.last_day}T12:00:00Z`); t += 86_400_000) {
    list.push(new Date(t).toISOString().slice(0, 10));
  }
  return list;
}

describe('the dates a college publishes', () => {
  it('are the ones on Dawson’s calendar', async () => {
    const dawson = (await read(student.id)).filter((r) => r.school === 'dawson');
    expect(dawson.map((r) => [r.first_day, r.last_day, r.title])).toEqual([
      ['2027-01-18', '2027-01-18', 'Registration ends'],
      ['2027-01-21', '2027-01-21', 'Late registration'],
      ['2027-01-27', '2027-01-27', 'Last day to change courses'],
      ['2027-02-12', '2027-02-12', 'Last day to withdraw'],
      ['2027-03-01', '2027-03-01', 'Last day to apply or change program'],
      ['2027-03-12', '2027-03-12', 'Final exam schedule is posted'],
      ['2027-03-12', '2027-03-12', 'Midterm assessments'],
      ['2027-04-07', '2027-04-07', 'Last day to drop a course'],
      ['2027-05-18', '2027-05-18', 'Study day'],
      ['2027-05-19', '2027-05-21', 'Final exams'],
      ['2027-05-25', '2027-05-28', 'Final exams'],
      ['2027-05-31', '2027-05-31', 'Reserve exam day'],
    ]);
  });

  it('are the ones on Vanier’s calendar', async () => {
    const vanier = (await read(student.id)).filter((r) => r.school === 'vanier');
    expect(vanier.map((r) => [r.first_day, r.last_day, r.title])).toEqual([
      ['2027-01-08', '2027-01-15', 'Registration period'],
      ['2027-01-19', '2027-01-25', 'Preference course change'],
      ['2027-02-12', '2027-02-12', 'Grades review deadline'],
      ['2027-02-12', '2027-02-12', 'Last day to withdraw'],
      ['2027-02-15', '2027-02-19', 'Confirmation of attendance'],
      ['2027-03-01', '2027-03-01', 'Last day to apply or change program'],
      ['2027-03-19', '2027-03-19', 'Midterm assessments'],
      ['2027-04-06', '2027-04-06', 'Last day to drop a course'],
      ['2027-05-17', '2027-05-21', 'Final exams'],
      ['2027-05-25', '2027-05-26', 'Final exams'],
      ['2027-06-09', '2027-06-09', 'Summer school starts'],
      ['2027-06-14', '2027-06-18', 'Registration period'],
    ]);
  });

  it('put no exam on a weekend, on Patriots’ Day, or before classes are over', async () => {
    const ends = new Map(
      (await db.admin<{ school: string; last_day: string }>(
        `select school, last_day::text from public.school_terms where term = 'winter-2027'`
      )).map((t) => [t.school, t.last_day])
    );
    const exams = (await read(student.id)).filter((r) => r.exams);
    expect(new Set(exams.map((r) => r.school))).toEqual(new Set(['dawson', 'vanier']));
    for (const row of exams) {
      for (const day of days(row)) {
        expect(weekday(day) % 6, `${row.school} ${day}`).not.toBe(0);
        expect(day).not.toBe('2027-05-24');
        expect(day > ends.get(row.school)!, `${row.school} ${day}`).toBe(true);
      }
    }
  });

  it('start and end on a weekday, every one of them', async () => {
    for (const row of await read(student.id)) {
      for (const day of [row.first_day, row.last_day]) expect(weekday(day) % 6, `${row.title} ${day}`).not.toBe(0);
    }
  });

  it('can be read by students only, and changed by none of them', async () => {
    expect(await read(null).catch(() => [])).toEqual([]);
    const add = `insert into public.school_dates (school, first_day, last_day, title) values ('dawson', '2027-02-02', '2027-02-02', 'nope')`;
    await expect(query(db, student.id, add)).rejects.toThrow();
    await expect(query(db, student.id, `update public.school_dates set title = 'nope'`)).rejects.toThrow();
    await expect(query(db, student.id, `delete from public.school_dates`)).rejects.toThrow();
  });
});

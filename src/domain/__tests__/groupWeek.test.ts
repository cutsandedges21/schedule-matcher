import { describe, expect, it } from 'vitest';
import { buildCalendar, friendDays, myDays } from '../classDays';
import { groupWeek } from '../groupWeek';
import type { ClassDay } from '../schoolCalendar';
import type { ClassMeeting } from '../types';
import { eachDateKey } from '../zonedTime';
import { LISTED, TERMS } from './collegeDates';

function meeting(name: string, days: number[]): ClassMeeting {
  return {
    id: name, name, instructor: null, room: null, courseCode: null, section: null,
    days, startMinute: 600, endMinute: 690, color: 'indigo',
  };
}

const WEEK = [meeting('Calc', [1, 3]), meeting('Chem', [2, 4]), meeting('Gym', [5])];
const range = { from: '2026-11-15', to: '2027-10-01' };
const calendar = (mine: readonly ClassDay[]) =>
  buildCalendar({ ...range, viewerSchool: 'vanier', mine, terms: TERMS, listed: LISTED });
const VANIER_DAYS = friendDays(calendar([]), 'vanier').days;

/** You, at Vanier, and friends by the college on their profile. */
function group(
  friends: Record<string, string | null>,
  { mine = VANIER_DAYS, classes = {} }: { mine?: readonly ClassDay[]; classes?: Record<string, ClassMeeting[]> } = {}
) {
  const all = calendar(mine);
  const people = [
    { name: 'you', classes: classes.you ?? WEEK, calendar: myDays(all) },
    ...Object.entries(friends).map(([name, school]) => ({
      name, classes: classes[name] ?? WEEK, calendar: friendDays(all, school),
    })),
  ];
  return (today: string) => groupWeek(people, today, range);
}

const everybody = group({ Noah: 'vanier', Amélie: 'dawson', Jordan: null, Sofia: 'john-abbott' });
const days = (classes: ClassMeeting[]) => Object.fromEntries(classes.map((c) => [c.name, c.days]));

describe('everybody’s classes in the real week', () => {
  it('is the usual week in term', () => {
    const { running, note, monday } = everybody('2027-02-02');
    expect(running).toEqual(Array(5).fill(WEEK));
    expect(note).toBeNull();
    expect(monday).toBe('2027-02-01');
  });

  it('is empty for everyone in the winter break', () => {
    expect(everybody('2026-12-29').running).toEqual([[], [], [], [], []]);
  });

  it('follows each person’s own college through the two study breaks', () => {
    const lengths = (today: string) => everybody(today).running.map((c) => c.length);
    expect(lengths('2027-03-10')).toEqual([0, 0, 3, 0, 3]);
    expect(lengths('2027-03-17')).toEqual([3, 3, 0, 3, 3]);
  });

  it('runs another weekday’s classes on a swapped day', () => {
    const [you, , amelie, , sofia] = everybody('2027-03-22').running;
    expect(days(you)).toEqual({ Calc: [1, 3, 4], Chem: [2] });
    expect(days(amelie)).toEqual({ Calc: [1, 3], Chem: [2], Gym: [4] });
    expect(days(sofia)).toEqual({ Calc: [1, 3], Chem: [2, 4] });
  });

  it('moves on at the weekend, unless somebody has class on Saturday', () => {
    expect(everybody('2027-02-06').monday).toBe('2027-02-08');
    const lab = group({ Amélie: 'dawson' }, { classes: { Amélie: [meeting('Lab', [6])] } });
    expect(lab('2027-02-06').monday).toBe('2027-02-01');
  });
});

describe('the line about it', () => {
  const both = group({ Noah: 'vanier' });
  const mixed = group({ Amélie: 'dawson' });
  const three = group({ Noah: 'vanier', Amélie: 'dawson' });

  it.each([
    ['the winter break', both, '2026-12-29', 'Winter break for both of you.'],
    ['the winter break, for more', everybody, '2026-12-29', 'Winter break for everyone.'],
    ['one college’s study break', three, '2027-03-10', 'Study break for you and Noah.'],
    ['your study break', mixed, '2027-03-10', 'Study break for you.'],
    ['a friend’s study break', mixed, '2027-03-17', 'Study break for Amélie.'],
    ['the end of the year', everybody, '2027-05-20', 'Classes are over for everyone.'],
    ['a day off', everybody, '2027-03-26', 'Good Friday. No classes Friday.'],
    ['a day off for one', group({ Sofia: 'john-abbott' }), '2027-04-13', 'Pre-EUF exam day. No classes Tuesday for you.'],
    ['the last day of a break', both, '2027-01-18', 'Winter break. No classes Monday.'],
    ['a college that starts a day later', mixed, '2027-01-19', 'Winter break. No classes Tuesday for Amélie.'],
    ['a swapped day', both, '2027-03-22', 'Monday schedule on Thursday. No classes Friday.'],
    ['swapped days that differ', mixed, '2027-03-22', 'Some classes are off or moved.'],
    ['days off that differ', mixed, '2027-01-18', 'Some classes are off.'],
    ['a break that starts on Monday', both, '2027-03-06', 'Study break for both of you.'],
    ['a day off next week', both, '2027-03-28', 'Easter Monday. No classes Monday.'],
  ])('names %s', (_, people, today, note) => {
    expect(people(today).note).toBe(note);
  });

  it('is silent once the day off is behind you', () => {
    expect(both('2027-03-30').note).toBeNull();
  });

  it('is silent when only somebody without classes is off', () => {
    expect(group({ Amélie: 'dawson' }, { classes: { Amélie: [] } })('2027-03-17').note).toBeNull();
    expect(group({ Noah: 'vanier' }, { classes: { Noah: [] } })('2027-03-10').note).toBe('Study break for both of you.');
  });

  it('minds a Saturday only when somebody has class on it', () => {
    const lab = group({ Amélie: 'dawson' }, { classes: { Amélie: [...WEEK, meeting('Lab', [6])] } });
    expect(lab('2027-05-13').note).toBeNull();
    expect(lab('2027-01-02').note).toBe('Winter break for both of you.');
  });

  it('says your own break switch is yours', () => {
    const mine = eachDateKey('2027-02-01', '2027-02-09').map((date) => ({ date, weekday: null, reason: 'On break' }));
    const paused = group({ Noah: 'vanier' }, { mine });
    expect(paused('2027-02-02').note).toBe('You’re on break.');
    expect(paused('2027-02-08').note).toBe('No classes Monday and Tuesday for you.');
  });

  it('does not repeat the switch when the college is off as well', () => {
    const mine = eachDateKey('2026-12-21', '2027-01-18').map((date) => ({ date, weekday: null, reason: 'On break' }));
    expect(group({ Noah: 'vanier' }, { mine })('2026-12-29').note).toBe('Winter break for both of you.');
  });
});

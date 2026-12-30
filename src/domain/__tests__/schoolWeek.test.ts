import { describe, expect, it } from 'vitest';
import type { ClassDay } from '../schoolCalendar';
import {
  breakAround,
  buildWeek,
  classesInWeek,
  isDayOff,
  runningWeekday,
  shownWeekStart,
} from '../schoolWeek';
import type { ClassMeeting } from '../types';
import { eachDateKey } from '../zonedTime';

function meeting(name: string, days: number[]): ClassMeeting {
  return {
    id: name,
    name,
    instructor: null,
    room: null,
    courseCode: null,
    section: null,
    days,
    startMinute: 600,
    endMinute: 690,
    color: 'indigo',
  };
}

const off = (from: string, to: string, reason: string): ClassDay[] =>
  eachDateKey(from, to).map((date) => ({ date, weekday: null, reason }));

// Vanier 2026-27, as migration 0020 seeds it.
const WINTER_BREAK = off('2026-12-11', '2027-01-18', 'Winter break');
const STUDY_BREAK = off('2027-03-08', '2027-03-12', 'Study break');
const EASTER: ClassDay[] = [
  { date: '2027-03-25', weekday: 1, reason: 'Monday schedule' },
  ...off('2027-03-26', '2027-03-26', 'Good Friday'),
  ...off('2027-03-29', '2027-03-29', 'Easter Monday'),
];
const EVERYTHING = [...WINTER_BREAK, ...STUDY_BREAK, ...EASTER];
const RANGE = { from: '2026-12-07', to: '2027-05-01' };

describe('buildWeek', () => {
  it('is always Monday to Sunday, with each date’s exception', () => {
    const week = buildWeek('2027-03-22', EASTER);
    expect(week.map((d) => d.weekday)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(week[0].date).toBe('2027-03-22');
    expect(week[6].date).toBe('2027-03-28');
    expect(week.map((d) => d.exception?.reason ?? null)).toEqual([
      null, null, null, 'Monday schedule', 'Good Friday', null, null,
    ]);
  });

  it('knows a day off from a day that runs another schedule', () => {
    const week = buildWeek('2027-03-22', EASTER);
    expect(week.map(isDayOff)).toEqual([false, false, false, false, true, false, false]);
    expect(runningWeekday(week[3])).toBe(1);
    expect(runningWeekday(week[2])).toBe(3);
  });
});

describe('shownWeekStart', () => {
  const weekdays = [meeting('Bio', [1, 3])];

  it('is this week on a weekday', () => {
    expect(shownWeekStart('2027-03-22', weekdays)).toBe('2027-03-22');
    expect(shownWeekStart('2027-03-26', weekdays)).toBe('2027-03-22');
  });

  it('is the coming week at the weekend', () => {
    expect(shownWeekStart('2027-03-27', weekdays)).toBe('2027-03-29');
    expect(shownWeekStart('2027-03-28', weekdays)).toBe('2027-03-29');
  });

  it('waits for a Saturday class, not past it', () => {
    const saturday = [meeting('Lab', [6])];
    expect(shownWeekStart('2027-03-27', saturday)).toBe('2027-03-22');
    expect(shownWeekStart('2027-03-28', saturday)).toBe('2027-03-29');
  });
});

describe('classesInWeek', () => {
  const classes = [meeting('Bio', [1, 3]), meeting('Gym', [5]), meeting('Art', [4])];

  it('leaves an ordinary week as it is', () => {
    expect(classesInWeek(classes, buildWeek('2027-02-01', [])).map((c) => c.days)).toEqual([[1, 3], [5], [4]]);
  });

  it('empties a day off and follows a swapped schedule', () => {
    const shown = classesInWeek(classes, buildWeek('2027-03-22', EASTER));
    // Thursday runs Monday's classes, so Art is not on; Friday is off, so Gym is not.
    expect(shown.map((c) => [c.name, c.days])).toEqual([['Bio', [1, 3, 4]]]);
  });

  it('has nothing left in a break', () => {
    expect(classesInWeek(classes, buildWeek('2026-12-28', WINTER_BREAK))).toEqual([]);
  });

  it('does not touch the classes it was given', () => {
    classesInWeek(classes, buildWeek('2027-03-22', EASTER));
    expect(classes[0].days).toEqual([1, 3]);
  });
});

describe('breakAround', () => {
  it('finds the whole winter break from any day in it', () => {
    const winter = { from: '2026-12-11', to: '2027-01-18', reason: 'Winter break', backOn: '2027-01-19' };
    expect(breakAround('2026-12-11', EVERYTHING, RANGE)).toEqual(winter);
    expect(breakAround('2026-12-29', EVERYTHING, RANGE)).toEqual(winter);
    expect(breakAround('2027-01-16', EVERYTHING, RANGE)).toEqual(winter);
    expect(breakAround('2027-01-18', EVERYTHING, RANGE)).toEqual(winter);
  });

  it('is over once classes are back', () => {
    expect(breakAround('2027-01-19', EVERYTHING, RANGE)).toBeNull();
    expect(breakAround('2026-12-10', EVERYTHING, RANGE)).toBeNull();
  });

  it('counts a single week off, and the weekend before it', () => {
    const study = { from: '2027-03-08', to: '2027-03-12', reason: 'Study break', backOn: '2027-03-15' };
    expect(breakAround('2027-03-10', EVERYTHING, RANGE)).toEqual(study);
    expect(breakAround('2027-03-06', EVERYTHING, RANGE)).toEqual(study);
  });

  it('does not call a long weekend a break', () => {
    expect(breakAround('2027-03-26', EVERYTHING, RANGE)).toBeNull();
    expect(breakAround('2027-03-28', EVERYTHING, RANGE)).toBeNull();
    expect(breakAround('2027-03-29', EVERYTHING, RANGE)).toBeNull();
  });

  it('says nothing about a date with a swapped schedule', () => {
    expect(breakAround('2027-03-25', EVERYTHING, RANGE)).toBeNull();
  });

  it('gives no return date when the calendar stops first', () => {
    expect(breakAround('2026-12-29', EVERYTHING, { from: '2026-12-28', to: '2027-01-10' })).toEqual({
      from: '2026-12-28',
      to: '2027-01-08',
      reason: 'Winter break',
      backOn: null,
    });
  });

  it('does not invent a return date after the last term it knows', () => {
    const summer = off('2027-05-15', '2027-07-31', 'Classes are over');
    const range = { from: '2027-05-01', to: '2028-04-01' };
    expect(breakAround('2027-06-10', [...EVERYTHING, ...summer], range)?.backOn).toBeNull();
  });

  it('believes the return date a student typed themselves', () => {
    const own = off('2027-01-04', '2027-01-22', 'On break');
    expect(breakAround('2027-01-06', own, RANGE)?.backOn).toBe('2027-01-25');
  });
});

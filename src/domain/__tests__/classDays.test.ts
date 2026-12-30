import { describe, expect, it } from 'vitest';
import { buildCalendar, friendDays, myDays, weekFor, type ClassCalendar } from '../classDays';
import type { ClassDay } from '../schoolCalendar';
import { classesInWeek } from '../schoolWeek';
import type { ClassMeeting } from '../types';
import { LISTED, TERMS } from './collegeDates';

/** What the database says about a Vanier student who has set nothing by hand. */
const VANIER_DAYS = friendDays(calendar('vanier', []), 'vanier').days;

function calendar(viewerSchool: string | null, mine: readonly ClassDay[], from = '2026-12-15', to = '2027-10-01'): ClassCalendar {
  return buildCalendar({ from, to, viewerSchool, mine, terms: TERMS, listed: LISTED });
}

const asVanier = calendar('vanier', VANIER_DAYS);
const asNobody = calendar(null, []);

/** 'off', the weekday whose classes run, or null for an ordinary day. */
function on(days: readonly ClassDay[], date: string): number | 'off' | null {
  const day = days.find((d) => d.date === date);
  return day ? (day.weekday ?? 'off') : null;
}

function meeting(name: string, days: number[]): ClassMeeting {
  return {
    id: name, name, instructor: null, room: null, courseCode: null, section: null,
    days, startMinute: 600, endMinute: 690, color: 'indigo',
  };
}

describe('a friend at a college with dates', () => {
  it('follows that college, whoever is looking', () => {
    for (const viewer of [asVanier, asNobody, calendar('dawson', [])]) {
      const dawson = friendDays(viewer, 'dawson').days;
      expect(on(dawson, '2026-12-29')).toBe('off');
      expect(on(dawson, '2027-01-19')).toBe('off');
      expect(on(dawson, '2027-01-20')).toBeNull();
      expect(on(dawson, '2027-03-10')).toBeNull();
      expect(on(dawson, '2027-03-17')).toBe('off');
      expect(on(dawson, '2027-03-25')).toBe(5);
    }
  });

  it('gives the reasons the database gives', () => {
    const { days } = friendDays(asVanier, 'dawson');
    const reason = (date: string) => days.find((d) => d.date === date)?.reason;
    expect(reason('2026-12-29')).toBe('Winter break');
    expect(reason('2027-03-17')).toBe('Study break');
    expect(reason('2027-05-20')).toBe('Classes are over');
  });
});

describe('a friend who has not picked a college', () => {
  it.each([null, 'default'])('%s counts as the viewer’s college', (school) => {
    const { days } = friendDays(asVanier, school);
    expect(on(days, '2026-12-29')).toBe('off');
    expect(on(days, '2027-01-19')).toBeNull();
    expect(on(days, '2027-03-10')).toBe('off');
    expect(on(days, '2027-03-17')).toBeNull();
    expect(on(days, '2027-03-25')).toBe(1);
  });

  it('is off only when every college is, for a viewer without one either', () => {
    const { days } = friendDays(asNobody, null);
    expect(on(days, '2026-12-29')).toBe('off');
    expect(on(days, '2027-03-10')).toBeNull();
    expect(on(days, '2027-03-26')).toBe('off');
  });
});

describe('a friend at a college without dates', () => {
  const { days } = friendDays(asVanier, 'john-abbott');

  it('is off only on days every college with dates is off', () => {
    expect(on(days, '2026-12-29')).toBe('off');
    expect(on(days, '2027-03-26')).toBe('off');
    expect(on(days, '2027-05-20')).toBe('off');
    // Vanier is back, Dawson is not.
    expect(on(days, '2027-01-19')).toBeNull();
    // One study break each, a week apart.
    expect(on(days, '2027-03-10')).toBeNull();
    expect(on(days, '2027-03-17')).toBeNull();
  });

  it('never runs another weekday’s schedule on somebody else’s word', () => {
    expect(on(days, '2027-03-25')).toBeNull();
  });

  it('keeps a shared reason, and is plain when the colleges disagree', () => {
    const reasons = buildCalendar({
      from: '2027-10-11', to: '2027-10-12', viewerSchool: null, mine: [],
      terms: TERMS.map((t) => ({ ...t, lastDay: '2027-12-01' })),
      listed: [
        { school: 'vanier', date: '2027-10-11', weekday: null, reason: 'Thanksgiving' },
        { school: 'dawson', date: '2027-10-11', weekday: null, reason: 'Thanksgiving' },
        { school: 'vanier', date: '2027-10-12', weekday: null, reason: 'Study day' },
        { school: 'dawson', date: '2027-10-12', weekday: null, reason: 'Open house' },
      ],
    });
    expect(friendDays(reasons, 'john-abbott').days.map((d) => d.reason)).toEqual(['Thanksgiving', 'No classes']);
  });
});

describe('the viewer', () => {
  it('goes by their own days, never by their college’s', () => {
    const mine: ClassDay[] = [{ date: '2027-02-02', weekday: null, reason: 'On break' }];
    const { days } = myDays(calendar('vanier', mine));
    expect(on(days, '2027-02-02')).toBe('off');
    expect(on(days, '2026-12-29')).toBeNull();
  });

  it('gets what a friend without a college gets when nothing is known about them', () => {
    const { days } = myDays(asNobody);
    expect(on(days, '2026-12-29')).toBe('off');
    expect(on(days, '2027-03-10')).toBeNull();
  });
});

describe('without a calendar', () => {
  const nothing = buildCalendar({ from: '2026-12-15', to: '2027-06-01', viewerSchool: 'vanier', mine: [], terms: [], listed: [] });

  it('makes every day an ordinary one, for everybody', () => {
    expect(myDays(nothing).days).toEqual([]);
    for (const school of [null, 'default', 'vanier', 'john-abbott']) expect(friendDays(nothing, school).days).toEqual([]);
  });
});

describe('weekFor', () => {
  const classes = [meeting('Chem', [2, 4]), meeting('Gym', [5])];
  const week = (school: string | null, today: string, viewer = asVanier, taken = classes) =>
    weekFor(taken, friendDays(viewer, school), today, viewer);

  it('is an ordinary week in term', () => {
    const { week: shown, onBreak } = week('vanier', '2027-02-02');
    expect(classesInWeek(classes, shown)).toEqual(classes);
    expect(onBreak).toBeNull();
  });

  it('is a break with the day classes are back', () => {
    expect(week('vanier', '2026-12-29').onBreak).toMatchObject({ reason: 'Winter break', backOn: '2027-01-19' });
    expect(week('dawson', '2026-12-29').onBreak).toMatchObject({ reason: 'Winter break', backOn: '2027-01-20' });
    expect(week(null, '2027-03-10').onBreak).toMatchObject({ reason: 'Study break', backOn: '2027-03-15' });
  });

  it('gives no return date for a college whose dates it does not have', () => {
    expect(week('john-abbott', '2026-12-29').onBreak).toMatchObject({ reason: 'Winter break', backOn: null });
  });

  it('gives no return date once the known terms are over', () => {
    expect(week('vanier', '2027-05-20').onBreak).toMatchObject({ reason: 'Classes are over', backOn: null });
  });

  it('is not a break on a day off, or once classes are back this week', () => {
    expect(week('vanier', '2027-03-26').onBreak).toBeNull();
    // Monday January 18 is still off, but Tuesday is not.
    expect(week('vanier', '2027-01-18').onBreak).toBeNull();
    expect(classesInWeek(classes, week('vanier', '2027-01-18').week).map((c) => c.days)).toEqual([[2, 4], [5]]);
  });

  it('shows the coming week at the weekend', () => {
    expect(week('vanier', '2027-03-06').week[0].date).toBe('2027-03-08');
    expect(week('vanier', '2027-03-06').onBreak).toMatchObject({ reason: 'Study break' });
  });
});

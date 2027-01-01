// @vitest-environment jsdom
// src/features/schedule/__tests__/useSchoolWeek.test.tsx
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TERMS } from '@/domain/__tests__/collegeDates';
import { termsFor, type CollegeTerm } from '@/domain/classTerms';
import type { ClassDay } from '@/domain/schoolCalendar';
import type { ClassMeeting } from '@/domain/types';
import { addDays, eachDateKey, type DateKey } from '@/domain/zonedTime';

/**
 * The logic under the hook has its own tests (domain/schoolWeek). These are
 * about what the hook adds: which dates it asks for, and which return dates it
 * believes. The calendar below answers the way `my_class_days` does, silent on
 * every date it knows nothing about.
 */
let calendar: ClassDay[] = [];
const listMyClassDays = vi.fn((from: DateKey, to: DateKey) =>
  Promise.resolve(calendar.filter((d) => from <= d.date && d.date <= to))
);

vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ profile: { school: 'vanier' } }) }));
let ownCollege = true;
let terms: CollegeTerm[] = [];
vi.mock('@/features/school/useMyTerms', () => ({ useMyTerms: () => ({ terms, ownCollege, loading: false }) }));
vi.mock('@/features/school/api', () => ({
  listMyClassDays: (from: DateKey, to: DateKey) => listMyClassDays(from, to),
}));

const { useSchoolWeek } = await import('../useSchoolWeek');

const off = (from: DateKey, to: DateKey, reason: string): ClassDay[] =>
  eachDateKey(from, to).map((date) => ({ date, weekday: null, reason }));

// Vanier 2026-27, as migration 0020 seeds it.
const WINTER = off('2026-12-11', '2027-01-18', 'Winter break');
const VANIER = [
  ...WINTER,
  ...off('2027-03-08', '2027-03-12', 'Study break'),
  ...off('2027-03-26', '2027-03-26', 'Good Friday'),
  ...off('2027-05-15', '2027-07-31', 'Classes are over'),
];

function meeting(days: number[]): ClassMeeting {
  return {
    id: `c${days.join('')}`, name: 'Bio', instructor: null, room: null, courseCode: null, section: null,
    days, startMinute: 600, endMinute: 690, color: 'indigo',
  };
}
const EVERY_DAY = [meeting([1, 2, 3, 4, 5])];

async function weekOn(date: DateKey, classes = EVERY_DAY) {
  vi.setSystemTime(new Date(`${date}T10:30:00`));
  const { result } = renderHook(() => useSchoolWeek(classes));
  await act(async () => {});
  return result.current;
}

beforeEach(() => {
  vi.useFakeTimers();
  calendar = VANIER;
  ownCollege = true;
  terms = [];
  listMyClassDays.mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('useSchoolWeek', () => {
  it('knows the break, from its first day to the week classes are back', async () => {
    expect((await weekOn('2026-12-10')).onBreak).toBeNull();
    for (const date of ['2026-12-11', '2026-12-29', '2027-01-10', '2027-01-15']) {
      expect((await weekOn(date)).onBreak).toMatchObject({ reason: 'Winter break', backOn: '2027-01-19' });
    }
    for (const date of ['2027-01-16', '2027-01-17', '2027-01-18']) {
      const { onBreak, week } = await weekOn(date);
      expect(onBreak).toBeNull();
      expect(week[0].date).toBe('2027-01-18');
    }
  });

  it('is an ordinary week when the calendar cannot be read', async () => {
    listMyClassDays.mockRejectedValueOnce(new Error('offline'));
    const { onBreak, week, loading } = await weekOn('2026-12-29');
    expect(loading).toBe(false);
    expect(onBreak).toBeNull();
    expect(week.every((day) => day.exception === null)).toBe(true);
  });

  it('is still the break on its last days, with nothing left on this week', async () => {
    expect((await weekOn('2027-01-18', [meeting([1])])).onBreak).toMatchObject({
      reason: 'Winter break',
      backOn: '2027-01-19',
    });
  });

  // Someone with a Saturday class is shown this week on a Saturday, everyone
  // else the coming one, and the classes arrive after the first request is out.
  it('asks once, whatever the classes turn out to be', async () => {
    vi.setSystemTime(new Date('2027-01-02T10:30:00'));
    const { result, rerender } = renderHook(({ classes }) => useSchoolWeek(classes), {
      initialProps: { classes: [] as ClassMeeting[] },
    });
    await act(async () => {});
    rerender({ classes: [meeting([6])] });
    expect(result.current.week[0].date).toBe('2026-12-28');
    expect(result.current.onBreak).toMatchObject({ reason: 'Winter break' });
    await act(async () => {});
    expect(listMyClassDays).toHaveBeenCalledTimes(1);
  });

  it('never asks for more than the year the database answers for', async () => {
    await weekOn('2026-12-29');
    const [from, to] = listMyClassDays.mock.calls[0];
    expect(to <= addDays(from, 366)).toBe(true);
  });
});

describe('the date classes are back', () => {
  it('is not known when the calendar only stops there', async () => {
    // Nothing is listed after July 31 because nobody has added the fall yet.
    for (const date of ['2027-05-17', '2027-05-20', '2027-07-28']) {
      expect((await weekOn(date)).onBreak).toMatchObject({ reason: 'Classes are over', backOn: null });
    }
  });

  it('is known as soon as the next term is in', async () => {
    calendar = [
      ...VANIER.filter((d) => d.date < '2027-05-15'),
      ...off('2027-05-15', '2027-08-22', 'Classes are over'),
      ...off('2027-10-11', '2027-10-11', 'Thanksgiving'),
    ];
    expect((await weekOn('2027-05-20')).onBreak).toMatchObject({ backOn: '2027-08-23' });
  });

  it('is the one the student typed when it is their own switch', async () => {
    calendar = off('2026-12-01', '2027-01-11', 'On break');
    expect((await weekOn('2026-12-29')).onBreak).toMatchObject({ reason: 'On break', backOn: '2027-01-12' });
  });

  it('is the college’s when that is later than the switch', async () => {
    calendar = [
      ...off('2026-12-01', '2027-01-04', 'On break'),
      ...off('2027-01-05', '2027-01-18', 'Winter break'),
      ...VANIER.filter((d) => d.date > '2027-01-18'),
    ];
    expect((await weekOn('2026-12-29')).onBreak).toMatchObject({ reason: 'On break', backOn: '2027-01-19' });
  });
});

describe('useSchoolWeek between two semesters', () => {
  it('never brings last semester’s classes back', async () => {
    terms = termsFor('vanier', TERMS);
    const fall = EVERY_DAY.map((c) => ({ ...c, savedOn: '2026-09-01' }));
    expect((await weekOn('2026-12-10', fall)).standing.kind).toBe('shown');
    expect((await weekOn('2026-12-31', fall)).standing).toEqual({ kind: 'old', from: '2027-01-15', due: false });
    expect((await weekOn('2027-02-02', fall)).standing).toEqual({ kind: 'old', from: null, due: true });
  });

  it('gives no return date to a student whose college has no dates here', async () => {
    ownCollege = false;
    expect((await weekOn('2026-12-31')).onBreak).toMatchObject({ reason: 'Winter break', backOn: null });
    calendar = off('2026-12-01', '2027-01-11', 'On break');
    expect((await weekOn('2026-12-31')).onBreak).toMatchObject({ backOn: '2027-01-12' });
  });
});

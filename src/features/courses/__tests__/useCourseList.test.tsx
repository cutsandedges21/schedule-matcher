// @vitest-environment jsdom
// src/features/courses/__tests__/useCourseList.test.tsx
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { TERMS } from '@/domain/__tests__/collegeDates';
import type { ShippedList } from '../lists';

let school: string | null = null;
const listSchoolTerms = vi.fn();
const loadCourseList = vi.fn();
const shipped: ShippedList[] = [
  { school: 'dawson', term: '20263', address: '/made-up-fall.json' },
  { school: 'dawson', term: '20271', address: '/made-up-winter.json' },
  { school: 'vanier', term: '20263', address: '/made-up-vanier.json' },
];
vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ profile: { school } }) }));
vi.mock('@/features/school/api', () => ({ listSchoolTerms: (id: string) => listSchoolTerms(id) }));
vi.mock('../lists', () => ({ COURSE_LISTS: shipped, loadCourseList: (file: ShippedList) => loadCourseList(file) }));
const { useCourseList } = await import('../useCourseList');

async function at(college: string | null, date: string) {
  school = college;
  vi.setSystemTime(new Date(`${date}T10:30:00-05:00`));
  const { result } = renderHook(() => useCourseList());
  const first = result.current;
  await act(async () => {});
  return { first, now: result.current };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  listSchoolTerms.mockReset().mockImplementation(async (id: string) => TERMS.filter((t) => t.school === id));
  loadCourseList.mockReset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('is the list for the semester under way, and between two for the next one', async () => {
  for (const [date, term, address] of [
    ['2026-12-09', 'Fall 2026', '/made-up-fall.json'],
    ['2026-12-10', 'Winter 2027', '/made-up-winter.json'],
    ['2027-05-17', 'Winter 2027', '/made-up-winter.json'],
  ]) {
    const { now } = await at('dawson', date);
    expect(now).toMatchObject({ courses: { college: 'Dawson', term }, why: null });
    // Nothing is fetched before somebody wants it.
    expect(loadCourseList).not.toHaveBeenCalled();
    await now.courses!.load();
    expect(loadCourseList.mock.calls).toEqual([[expect.objectContaining({ address })]]);
    loadCourseList.mockClear();
    cleanup();
  }
});

it('never makes anybody wait for it: until it is known, a class can be typed in', async () => {
  const { first } = await at('dawson', '2026-12-31');
  expect(first).toEqual({ courses: null, why: 'Dawson’s course list is not here right now, so type this one in.' });
});

it('says why when there is none', async () => {
  const why = async (college: string | null, date = '2026-12-31') => {
    const { now } = await at(college, date);
    cleanup();
    expect(now.courses).toBeNull();
    return now.why;
  };
  expect(await why('vanier')).toBe('Vanier’s course list for Winter 2027 is not out yet, so type this one in.');
  expect(await why('dawson', '2027-06-01')).toBe('Dawson’s next course list is not out yet, so type this one in.');
  listSchoolTerms.mockClear().mockRejectedValue(new Error('offline'));
  expect(await why('dawson')).toBe('Dawson’s course list is not here right now, so type this one in.');

  listSchoolTerms.mockClear();
  expect(await why('john-abbott')).toBe('Only Vanier and Dawson have a course list in the app, so type this one in.');
  // Asked on the way in (CollegePage), and said theirs isn't there.
  expect(await why(null)).toBe('Only Vanier and Dawson have a course list in the app, so type this one in.');
  expect(listSchoolTerms).not.toHaveBeenCalled();
});

// @vitest-environment jsdom
// src/features/school/__tests__/useClassCalendar.test.tsx
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { buildCalendar, friendDays, type ClassCalendar } from '@/domain/classDays';
import { LISTED, TERMS } from '@/domain/__tests__/collegeDates';
import { daysBetween } from '@/domain/zonedTime';

const load = vi.fn();
vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ profile: { school: 'vanier' } }) }));
vi.mock('../api', () => ({ loadClassCalendar: (...args: unknown[]) => load(...args) }));

const { useClassCalendar } = await import('../useClassCalendar');

const loaded = buildCalendar({
  from: '2026-12-15', to: '2027-12-14', viewerSchool: 'vanier', mine: [], terms: TERMS, listed: LISTED,
});
const offToday = (calendar: ClassCalendar) => friendDays(calendar, null).days.some((d) => d.date === '2026-12-29');
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
  load.mockReset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('asks for no more dates than the database allows', async () => {
  load.mockResolvedValue(loaded);
  const { result } = renderHook(() => useClassCalendar('2026-12-29'));
  await wait(0);
  const [school, from, to] = load.mock.calls[0];
  expect(school).toBe('vanier');
  expect(daysBetween(from, to)).toBeLessThanOrEqual(366);
  expect(result.current.loading).toBe(false);
  expect(offToday(result.current.calendar)).toBe(true);
});

it('makes every day ordinary when it cannot be loaded', async () => {
  load.mockRejectedValue(new Error('offline'));
  const { result } = renderHook(() => useClassCalendar('2026-12-29'));
  await wait(0);
  expect(result.current.loading).toBe(false);
  expect(offToday(result.current.calendar)).toBe(false);
});

it('keeps nobody waiting, and still uses a late answer', async () => {
  let answer: (calendar: ClassCalendar) => void = () => {};
  load.mockReturnValue(new Promise<ClassCalendar>((resolve) => (answer = resolve)));
  const { result } = renderHook(() => useClassCalendar('2026-12-29'));
  expect(result.current.loading).toBe(true);
  await wait(2000);
  expect(result.current.loading).toBe(false);
  expect(offToday(result.current.calendar)).toBe(false);
  await act(async () => answer(loaded));
  expect(offToday(result.current.calendar)).toBe(true);
});

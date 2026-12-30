// src/domain/plan.ts
//
// "Plan this" on a compare: a weekly free window ("Mondays, 2:00 to 5:00") has
// to become a real date and time before it can be an event.
import { addDays, isoWeekday, type DateKey } from './zonedTime';
import type { Interval } from './types';

export const PLAN_STEP_MINUTES = 30;
const DURATIONS = [30, 45, 60, 90, 120, 180];

/** Meeting lengths that fit in the window. Never empty for a window of 30 minutes or more. */
export function durationsWithin(window: Interval): number[] {
  return DURATIONS.filter((d) => d <= window.end - window.start);
}

/** Start times inside the window that leave room for the whole meeting. */
export function startTimesWithin(window: Interval, durationMinutes: number): number[] {
  const starts: number[] = [];
  for (let m = window.start; m + durationMinutes <= window.end; m += PLAN_STEP_MINUTES) starts.push(m);
  return starts;
}

/**
 * The next dates on that weekday. Today counts only while the meeting could
 * still start later than now.
 */
export function upcomingDates(
  weekday: number,
  now: { date: DateKey; minute: number },
  latestStart: number,
  count = 4
): DateKey[] {
  let first = addDays(now.date, (weekday - isoWeekday(now.date) + 7) % 7);
  if (first === now.date && latestStart <= now.minute) first = addDays(first, 7);
  return Array.from({ length: count }, (_, i) => addDays(first, i * 7));
}

export interface PlanParams {
  usernames: string[];
  weekday: number;
  window: Interval;
}

export function planPath({ usernames, weekday, window }: PlanParams): string {
  const params = new URLSearchParams({
    with: usernames.join(','),
    day: String(weekday),
    from: String(window.start),
    to: String(window.end),
  });
  return `/plan?${params}`;
}

/** Null for a hand-edited or truncated link; the page then says so. */
export function parsePlanParams(params: URLSearchParams): PlanParams | null {
  const usernames = [...new Set((params.get('with') ?? '').split(',').map((u) => u.trim()).filter(Boolean))];
  const weekday = Number(params.get('day'));
  const start = Number(params.get('from') ?? NaN);
  const end = Number(params.get('to') ?? NaN);
  if (usernames.length === 0) return null;
  if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7) return null;
  if (!Number.isInteger(start) || !Number.isInteger(end)) return null;
  if (start < 0 || end > 1440 || end - start < PLAN_STEP_MINUTES) return null;
  return { usernames, weekday, window: { start, end } };
}

/** "alice", "alice and bob", "alice, bob and cara". */
export function joinNames(names: readonly string[]): string {
  if (names.length < 2) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

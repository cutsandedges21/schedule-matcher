// src/domain/plan.ts
//
// "Plan this" on a compare: a weekly free window ("Mondays, 2:00 to 5:00") has
// to become a real date and time before it can be an event. A window found in
// this very week comes with its date; one from the usual week has to find a
// week that is like it.
import { addDays, isDateKey, isoWeekday, type DateKey } from './zonedTime';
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
 * What is left of a window on one date: all of it later on, the part still to
 * come today. Null once there is no room for the shortest meeting.
 */
export function timeLeft(window: Interval, date: DateKey, now: { date: DateKey; minute: number }): Interval | null {
  if (date < now.date) return null;
  let { start } = window;
  if (date === now.date) while (start <= now.minute) start += PLAN_STEP_MINUTES;
  return window.end - start < PLAN_STEP_MINUTES ? null : { start, end: window.end };
}

/**
 * The next ordinary dates on that weekday. `changed` holds the dates somebody
 * in the plan has a day off or another day's classes, when their usual week
 * says nothing about who is free; dates after `until` are unknown. Today counts
 * only while the meeting could still start later than now.
 */
export function upcomingDates(
  weekday: number,
  now: { date: DateKey; minute: number },
  latestStart: number,
  { changed, until, count = 4 }: { changed: ReadonlySet<DateKey>; until: DateKey; count?: number }
): DateKey[] {
  let first = addDays(now.date, (weekday - isoWeekday(now.date) + 7) % 7);
  if (first === now.date && latestStart <= now.minute) first = addDays(first, 7);
  const dates: DateKey[] = [];
  for (let date = first; date <= until && dates.length < count; date = addDays(date, 7)) {
    if (!changed.has(date)) dates.push(date);
  }
  return dates;
}

/** The form for a plan with these already in it. Without a space it stays between the people invited. */
export function newEventPath(
  spaceId: string | null,
  { start, end, title, invite }: { start: number; end: number; title: string; invite: readonly string[] }
): string {
  const params = new URLSearchParams({ start: String(start), end: String(end), title, invite: invite.join(',') });
  return `${spaceId === null ? '/plans/new' : `/spaces/${spaceId}/events/new`}?${params}`;
}

export interface PlanParams {
  usernames: string[];
  weekday: number;
  /** The one date the window is for. Null when it comes from the usual week. */
  date: DateKey | null;
  window: Interval;
}

export function planPath({ usernames, weekday, date, window }: PlanParams): string {
  const params = new URLSearchParams({
    with: usernames.join(','),
    ...(date ? { on: date } : { day: String(weekday) }),
    from: String(window.start),
    to: String(window.end),
  });
  return `/plan?${params}`;
}

/** Null for a hand-edited or truncated link; the page then says so. */
export function parsePlanParams(params: URLSearchParams): PlanParams | null {
  const usernames = [...new Set((params.get('with') ?? '').split(',').map((u) => u.trim()).filter(Boolean))];
  const date = params.get('on');
  if (date !== null && !isDateKey(date)) return null;
  const weekday = date ? isoWeekday(date) : Number(params.get('day'));
  const start = Number(params.get('from') ?? NaN);
  const end = Number(params.get('to') ?? NaN);
  if (usernames.length === 0) return null;
  if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7) return null;
  if (!Number.isInteger(start) || !Number.isInteger(end)) return null;
  if (start < 0 || end > 1440 || end - start < PLAN_STEP_MINUTES) return null;
  return { usernames, weekday, date, window: { start, end } };
}

/** "alice", "alice and bob", "alice, bob and cara". */
export function joinNames(names: readonly string[]): string {
  if (names.length < 2) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

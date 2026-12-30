// src/domain/schoolWeek.ts
//
// One real week of a timetable. A saved schedule is a week with no dates on
// it; the college calendar says which dates differ. Schedule, Compare and a
// friend's page all join the two here, so they cannot disagree.
import type { ClassDay } from './schoolCalendar';
import type { ClassMeeting } from './types';
import { addDays, isoWeekday, startOfWeek, type DateKey } from './zonedTime';

export interface WeekDay {
  /** 1 = Monday .. 7 = Sunday, the numbering `classes.days` uses. */
  weekday: number;
  date: DateKey;
  /** What the calendar says about this date. Null on an ordinary day. */
  exception: ClassDay | null;
}

/** Monday to Sunday, always seven days. */
export type SchoolWeek = readonly WeekDay[];

export function buildWeek(monday: DateKey, exceptions: readonly ClassDay[]): SchoolWeek {
  const byDate = new Map(exceptions.map((e) => [e.date, e]));
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i);
    return { weekday: i + 1, date, exception: byDate.get(date) ?? null };
  });
}

/**
 * The Monday of the week to show: this week, or the coming one once a weekend
 * has nothing left in it. Someone with a Saturday class keeps this week until
 * that Saturday is over.
 */
export function shownWeekStart(today: DateKey, classes: readonly Pick<ClassMeeting, 'days'>[]): DateKey {
  const monday = startOfWeek(today);
  const weekday = isoWeekday(today);
  if (weekday <= 5 || classes.some((c) => c.days.some((d) => d >= weekday))) return monday;
  return addDays(monday, 7);
}

/** The weekday whose classes run on that date; null when none do. */
export function runningWeekday(day: WeekDay): number | null {
  return day.exception ? day.exception.weekday : day.weekday;
}

export function isDayOff(day: WeekDay): boolean {
  return runningWeekday(day) === null;
}

/**
 * The timetable as it runs that week: nothing on a day off, and Friday's
 * classes on a Thursday the college runs as a Friday. A class left with no day
 * is dropped.
 */
export function classesInWeek(classes: readonly ClassMeeting[], week: SchoolWeek): ClassMeeting[] {
  return classes.flatMap((meeting) => {
    const days = week
      .filter((day) => {
        const runs = runningWeekday(day);
        return runs !== null && meeting.days.includes(runs);
      })
      .map((day) => day.weekday);
    return days.length > 0 ? [{ ...meeting, days }] : [];
  });
}

export interface Break {
  /** First and last weekday without classes. */
  from: DateKey;
  to: DateKey;
  reason: string;
  /** The first weekday with classes again. Null when the calendar does not say. */
  backOn: DateKey | null;
}

/** Fewer weekdays off than this is a day off or a long weekend, not a break. */
const BREAK_WEEKDAYS = 5;

/**
 * The break `date` falls in: a full week or more of weekdays off in a row.
 * Weekends inside it neither count nor end it, and a weekend date belongs to
 * whatever Monday brings.
 *
 * `from` and `to` are the dates `exceptions` was asked for. Outside them the
 * calendar is unknown, so a break that runs to the edge has no `backOn`.
 */
export function breakAround(
  date: DateKey,
  exceptions: readonly ClassDay[],
  { from, to }: { from: DateKey; to: DateKey }
): Break | null {
  const byDate = new Map(exceptions.map((e) => [e.date, e]));
  const off = (key: DateKey) => byDate.get(key)?.weekday === null;

  const weekday = isoWeekday(date);
  const start = weekday > 5 ? addDays(date, 8 - weekday) : date;
  if (start > to || !off(start)) return null;

  let first = start;
  let last = start;
  let count = 1;
  for (let d = previousWeekday(start); d >= from && off(d); d = previousWeekday(d)) {
    first = d;
    count += 1;
  }
  let next = nextWeekday(start);
  for (; next <= to && off(next); next = nextWeekday(next)) {
    last = next;
    count += 1;
  }
  if (count < BREAK_WEEKDAYS) return null;

  // A silent date after the break is only a return if somebody published it. The
  // calendar also goes silent after the last term it knows, and that is not a
  // promise that classes start the next day. A student who typed their own dates
  // ('On break') gave the return date themselves.
  const published =
    byDate.get(last)?.reason === 'On break' || exceptions.some((e) => e.date > next);

  return {
    from: first,
    to: last,
    reason: byDate.get(start)?.reason ?? 'Break',
    backOn: next <= to && published ? next : null,
  };
}

function nextWeekday(key: DateKey): DateKey {
  const weekday = isoWeekday(key);
  return addDays(key, weekday >= 5 ? 8 - weekday : 1);
}

function previousWeekday(key: DateKey): DateKey {
  const weekday = isoWeekday(key);
  return addDays(key, weekday === 1 ? -3 : weekday === 7 ? -2 : -1);
}

// src/domain/groupWeek.ts
//
// A group's real week: everybody's classes as they run on its dates, and one
// line about what the college calendar changes in it.
import { BREAK_SWITCH, breakFor, type ClassCalendar, type PersonDays } from './classDays';
import { WEEKDAY_NAMES, WEEKDAYS } from './constants';
import { joinNames } from './plan';
import { buildWeek, classesInWeek, isDayOff, runningWeekday, shownWeekStart, type WeekDay } from './schoolWeek';
import type { ClassMeeting } from './types';
import type { DateKey } from './zonedTime';

export interface GroupPerson {
  /** As it reads mid-sentence: "you", "Noah". */
  name: string;
  /** Their usual week. */
  classes: readonly ClassMeeting[];
  calendar: PersonDays;
  /** They have classes saved, even if `classes` leaves them out between terms. */
  hasClasses?: boolean;
}

export interface GroupWeek {
  monday: DateKey;
  /** Each person's classes as they run that week, in the order given. */
  running: ClassMeeting[][];
  /** Null when the calendar changes nothing in what is left of the week. */
  note: string | null;
}

export function groupWeek(
  people: readonly GroupPerson[],
  today: DateKey,
  range: Pick<ClassCalendar, 'from' | 'to'>
): GroupWeek {
  const monday = shownWeekStart(today, people.flatMap((p) => p.classes));
  const from = today > monday ? today : monday;
  const weeks = people.map((p) => buildWeek(monday, p.calendar.days));
  const left = people.map((person, i) => {
    const days = weeks[i].filter((day) => day.date >= from);
    return {
      ...person,
      changes: days.filter((day) => day.exception && matters(day, person.classes)),
      onBreak: days.every((day) => !isWeekday(day) || isDayOff(day)) ? breakFor(person.calendar, from, range) : null,
    };
  });
  return { monday, running: people.map((p, i) => classesInWeek(p.classes, weeks[i])), note: describe(left) };
}

type Left = GroupPerson & {
  /** What the calendar changes for them from today on. */
  changes: WeekDay[];
  /** Set when they are on a break and have no weekday with classes left. */
  onBreak: { reason: string } | null;
};

function describe(people: readonly Left[]): string | null {
  // A day off changes nothing for somebody without classes, who still counts below.
  if (!people.some((p) => (p.hasClasses ?? p.classes.length > 0) && p.changes.length > 0)) return null;
  const changed = people.filter((p) => p.changes.length > 0);

  if (changed.every((p) => p.onBreak)) {
    const away = people.filter((p) => p.onBreak);
    const reasons = distinct(away.map((p) => p.onBreak!.reason).filter((r) => r !== BREAK_SWITCH));
    if (reasons.length === 0) return 'You’re on break.';
    return `${reasons.length === 1 ? reasons[0] : 'No classes'} for ${whoOf(away, people)}.`;
  }

  const off = changed[0].changes.filter(isDayOff);
  const swapped = changed[0].changes.filter((day) => !isDayOff(day));
  const some = changed.length < people.length ? ` for ${whoOf(changed, people)}` : '';
  const alike =
    distinct(changed.map((p) => p.changes.map((d) => `${d.weekday}-${runningWeekday(d)}`).join())).length === 1;

  // Too much to spell out in one line: the strip below shows which days.
  if (!alike || (some && off.length > 0 && swapped.length > 0)) {
    const every = changed.flatMap((p) => p.changes);
    if (every.every(isDayOff)) return 'Some classes are off.';
    return every.some(isDayOff) ? 'Some classes are off or moved.' : 'Some classes are moved.';
  }

  const reasons = distinct(changed.flatMap((p) => p.changes.map((d) => d.exception!.reason)));
  return [
    ...swapped.map((day) => `${WEEKDAY_NAMES[runningWeekday(day)!]} schedule on ${WEEKDAY_NAMES[day.weekday]}${some}.`),
    ...(swapped.length === 0 && reasons.length === 1 && reasons[0] !== BREAK_SWITCH ? [`${reasons[0]}.`] : []),
    ...(off.length > 0 ? [`No classes ${joinNames(off.map((day) => WEEKDAY_NAMES[day.weekday]))}${some}.`] : []),
  ].join(' ');
}

function whoOf(some: readonly GroupPerson[], everyone: readonly GroupPerson[]): string {
  if (some.length < everyone.length) return joinNames(some.map((p) => p.name));
  return everyone.length === 2 ? 'both of you' : 'everyone';
}

const isWeekday = (day: WeekDay) => day.weekday <= WEEKDAYS.length;

/** A Saturday off is news only to somebody with class on Saturday. */
function matters(day: WeekDay, classes: readonly ClassMeeting[]): boolean {
  const runs = runningWeekday(day);
  return isWeekday(day) || classes.some((c) => c.days.includes(day.weekday) || (runs !== null && c.days.includes(runs)));
}

const distinct = <T,>(values: readonly T[]): T[] => [...new Set(values)];

// src/domain/classDays.ts
//
// Whose classes run on which dates: the student looking, and each friend.
//
// For the student the database answers (`my_class_days`), with their own term
// dates and break switch in it. A friend's are private, so theirs is worked out
// here from what the colleges publish and nothing else.
//
// The rule of migration 0020 holds here too: never call a time free unless the
// data says so.
import { termsFor, type CollegeTerm } from './classTerms';
import { schoolDayFor, type ClassDay, type TermDates } from './schoolCalendar';
import { breakAround, buildWeek, classesInWeek, shownWeekStart, type Break, type SchoolWeek } from './schoolWeek';
import { DEFAULT_SCHOOL_ID } from './schools';
import type { ClassMeeting } from './types';
import { eachDateKey, type DateKey } from './zonedTime';

/** What the database calls the break switch. Only ever the viewer's own. */
export const BREAK_SWITCH = 'On break';

/** One person's calendar. */
export interface PersonDays {
  /** The dates that are not an ordinary week day. */
  days: readonly ClassDay[];
  /** Their college's terms; empty when the app does not have them. */
  terms: readonly TermDates[];
  /** The terms that decide whether their classes show: their college's, or what every college agrees on. */
  showsBy: readonly TermDates[];
}

/** Everything needed to say who has classes on the dates from `from` to `to`. */
export interface ClassCalendar {
  from: DateKey;
  to: DateKey;
  viewerSchool: string | null;
  mine: readonly ClassDay[];
  /** By college id, only the ones the app has term dates for. */
  colleges: ReadonlyMap<string, PersonDays>;
  /** The dates every one of those colleges is off. */
  shared: PersonDays;
}

export function buildCalendar({
  from,
  to,
  viewerSchool,
  mine,
  terms,
  listed,
}: {
  from: DateKey;
  to: DateKey;
  viewerSchool: string | null;
  /** What `my_class_days` says about the student looking. */
  mine: readonly ClassDay[];
  /** Every college's rows of `school_terms` and `school_days`. */
  terms: readonly CollegeTerm[];
  listed: readonly (ClassDay & { school: string })[];
}): ClassCalendar {
  const dates = eachDateKey(from, to);
  const colleges = new Map<string, PersonDays>();
  for (const school of new Set(terms.map((t) => t.school))) {
    const own = terms.filter((t) => t.school === school);
    const onDate = new Map(listed.filter((d) => d.school === school).map((d) => [d.date, d]));
    colleges.set(school, {
      terms: own,
      showsBy: own,
      days: dates.flatMap((date) => schoolDayFor(date, own, onDate.get(date) ?? null) ?? []),
    });
  }
  return { from, to, viewerSchool, mine, colleges, shared: { terms: [], showsBy: termsFor(null, terms), days: sharedDaysOff([...colleges.values()], dates) } };
}

function sharedDaysOff(colleges: readonly PersonDays[], dates: readonly DateKey[]): ClassDay[] {
  const onDate = colleges.map((c) => new Map(c.days.map((d) => [d.date, d])));
  return dates.flatMap((date) => {
    const said = onDate.map((days) => days.get(date));
    if (said.length === 0 || said.some((day) => day?.weekday !== null)) return [];
    const reasons = new Set(said.map((day) => day!.reason));
    return [{ date, weekday: null, reason: reasons.size === 1 ? [...reasons][0] : 'No classes' }];
  });
}

/**
 * A friend's days, from their college's dates. No college picked counts as the
 * viewer's, because friends are nearly always at the same one. With no dates to
 * go by, only a day every college is off counts as off.
 */
export function friendDays(calendar: ClassCalendar, school: string | null): PersonDays {
  const theirs = school === null || school === DEFAULT_SCHOOL_ID ? calendar.viewerSchool : school;
  return calendar.colleges.get(theirs ?? '') ?? calendar.shared;
}

/** The viewer's own days. Nothing on record for them reads as it would for a friend without dates. */
export function myDays(calendar: ClassCalendar): PersonDays {
  if (calendar.mine.length === 0) return calendar.shared;
  const { terms, showsBy } = calendar.colleges.get(calendar.viewerSchool ?? '') ?? calendar.shared;
  return { days: calendar.mine, terms, showsBy };
}

/**
 * The break somebody is in on `date`. It has a return date only when that date
 * is inside a term the app knows, or when the student set it by hand: the day
 * another college is back says nothing about theirs.
 */
export function breakFor(person: PersonDays, date: DateKey, { from, to }: Pick<ClassCalendar, 'from' | 'to'>): Break | null {
  const found = breakAround(date, person.days, { from, to });
  if (!found?.backOn) return found;
  const { backOn } = found;
  const known =
    person.terms.some((t) => t.firstDay <= backOn && backOn <= t.lastDay) ||
    person.days.some((d) => d.date === found.to && d.reason === BREAK_SWITCH);
  return known ? found : { ...found, backOn: null };
}

/**
 * The week to show for a timetable, and the break it is in. `onBreak` is null in
 * an ordinary week, on a single day off, and in the last days of a break once
 * this week still has classes in it.
 */
export function weekFor(
  classes: readonly ClassMeeting[],
  person: PersonDays,
  today: DateKey,
  range: Pick<ClassCalendar, 'from' | 'to'>
): { week: SchoolWeek; onBreak: Break | null } {
  const monday = shownWeekStart(today, classes);
  const week = buildWeek(monday, person.days);
  const from = today > monday ? today : monday;
  const classesLeft = classesInWeek(classes, week.filter((day) => day.date >= from)).length > 0;
  return { week, onBreak: classesLeft ? null : breakFor(person, from, range) };
}

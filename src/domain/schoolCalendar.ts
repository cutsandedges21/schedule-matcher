// src/domain/schoolCalendar.ts
//
// Shapes and wording for term dates. Which dates have classes is decided in
// Postgres (migration 0020, private.class_day_exceptions). The one thing worked
// out here is `schoolDayFor`, for a friend: the database only answers for you.
// Whose college a friend goes by is in classDays.ts.
import { addDays, daysBetween, formatDateKey, parseDateKey, type DateKey } from './zonedTime';

export interface SchoolTerm {
  name: string;
  firstDay: DateKey;
  lastDay: DateKey;
}

export interface ClassDay {
  date: DateKey;
  /** Null on a day with no classes; otherwise the weekday whose schedule runs. */
  weekday: number | null;
  reason: string;
}

/** A deadline, an exam period, registration: what a college publishes that does not change who has class. */
export interface CollegeDate {
  title: string;
  /** One more line where the title needs it: "From a course or the college". */
  note: string | null;
  firstDay: DateKey;
  lastDay: DateKey;
  exams: boolean;
}

export interface TermSettings {
  firstDay: DateKey | null;
  lastDay: DateKey | null;
  /** The break switch: no classes before this date. */
  backOn: DateKey | null;
}

/** The term under way, else the next one. Null when every known term is over. */
export function currentOrNextTerm(terms: readonly SchoolTerm[], today: DateKey): SchoolTerm | null {
  return (
    [...terms].sort((a, b) => a.firstDay.localeCompare(b.firstDay)).find((t) => t.lastDay >= today) ?? null
  );
}

/** One row of `school_terms`, with the date a break is known to last through. */
export interface TermDates {
  firstDay: DateKey;
  lastDay: DateKey;
  breakUntil: DateKey | null;
  /** From here the app shows this term's classes, before they start. Null: from the first day. */
  showFrom: DateKey | null;
}

/**
 * What a college's calendar says about one date: null for an ordinary day.
 *
 * The school half of `private.class_day_exceptions`, down to the reasons it
 * gives. A friend's own break switch is private, so it is not counted here.
 */
export function schoolDayFor(date: DateKey, terms: readonly TermDates[], listed: ClassDay | null): ClassDay | null {
  const inTerm = terms.some((t) => t.firstDay <= date && date <= t.lastDay);
  const between =
    !inTerm &&
    terms.some(
      (t) => t.lastDay < date && ((t.breakUntil !== null && date <= t.breakUntil) || terms.some((n) => n.firstDay > date))
    );
  if (!between) return listed;
  const { month } = parseDateKey(date);
  return { date, weekday: null, reason: month === 12 || month === 1 ? 'Winter break' : 'Classes are over' };
}

export interface DayRun {
  from: DateKey;
  to: DateKey;
  reason: string;
  /** False for a day that runs another weekday's schedule. */
  off: boolean;
}

/** Folds five "Study break" rows into one line. Weekends between two runs do not join them. */
export function groupClassDays(days: readonly ClassDay[]): DayRun[] {
  const runs: DayRun[] = [];
  for (const day of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    const last = runs[runs.length - 1];
    const off = day.weekday === null;
    if (last && last.reason === day.reason && last.off === off && addDays(last.to, 1) === day.date) last.to = day.date;
    else runs.push({ from: day.date, to: day.date, reason: day.reason, off });
  }
  return runs;
}

export function formatRun(run: Pick<DayRun, 'from' | 'to'>): string {
  return daysBetween(run.from, run.to) === 0
    ? formatDateKey(run.from)
    : `${formatDateKey(run.from)} – ${formatDateKey(run.to)}`;
}

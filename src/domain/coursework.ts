// src/domain/coursework.ts
//
// Tests, assignments and community events from Omnivox: which class each belongs
// to, when it is due in words, what is ahead and what is over. Pure, like the
// rest of domain/.
import { colorForClass } from './color';
import { normalizeClassName } from './text';
import type { ClassMeeting } from './types';
import { DEFAULT_TIME_ZONE, addDays, daysBetween, epochToZoned, formatDateKey, startOfWeek, todayIn, type DateKey } from './zonedTime';

export interface CourseworkItem {
  id: string;
  /** An 'event' is from a community at the college, 'calendar' from the academic calendar. */
  kind: 'test' | 'assignment' | 'event' | 'calendar';
  title: string;
  /** Omnivox's own name for the course, or for the community behind an event. */
  courseName: string | null;
  courseCode: string | null;
  section: string | null;
  dueAt: number;
  allDay: boolean;
  doneAt: number | null;
}

export interface CourseworkSync {
  status: 'ok' | 'error';
  lastOkAt: number | null;
  /** What the student does not want to see. */
  hidden: readonly Category[];
}

/** What a student can show or hide, in the order of the switches. */
export const CATEGORIES = [
  { id: 'test', label: 'Tests' },
  { id: 'homework', label: 'Homework' },
  { id: 'assignment', label: 'Assignments' },
  { id: 'event', label: 'Community' },
  { id: 'calendar', label: 'Calendar' },
] as const;
export type Category = (typeof CATEGORIES)[number]['id'];

/** Something to do, not only something that happens. */
export const isToDo = (item: CourseworkItem) => item.kind === 'test' || item.kind === 'assignment';

const HOMEWORK = /web\s*work|home\s*work|\bdevoirs?\b/i;
const TEST = /\b(finale?s?|lia|exam(en)?s?|mid-?\s?terms?|quiz(zes)?|tests?)\b/i;
const WRITTEN_IN_CLASS = /\bin[\s-]class\s+(essay|writing)\b|\b(essay|writing)\b.*\bin[\s-]class\b/i;
const GROUP_WORK = /\b(group|team)[\s-]*(work|project|assignment|presentation)s?\b/i;
/** A step on the way to a test or a final, handed in before it. */
const STEP = /\b(proposal|outline|draft|bibliography|corrections?|practice|mock)s?\b|\bfinal (version|copy)\b|\b(exam|test|quiz|final|lia|mid-?\s?term) (review|prep|plan|topic)\b(?! of)/i;

/**
 * Teachers post the same work now as a test, now as an assignment, so the name
 * decides when it is clear. "Project" and "essay" can be either: the words
 * around them tell. A name that says neither, or both, stays as it was posted.
 */
export function categoryOf(item: CourseworkItem): Category {
  if (!isToDo(item)) return item.kind;
  if (HOMEWORK.test(item.title)) return 'homework';
  if (STEP.test(item.title)) return 'assignment';
  const test = TEST.test(item.title) || WRITTEN_IN_CLASS.test(item.title);
  if (test === GROUP_WORK.test(item.title)) return item.kind;
  return test ? 'test' : 'assignment';
}

export function shown(items: readonly CourseworkItem[], hidden: readonly Category[]): CourseworkItem[] {
  return items.filter((i) => !hidden.includes(categoryOf(i)));
}

/**
 * Omnivox ends a login within hours, so an update needs the student. After this
 * many days the app suggests one. They can always do it sooner.
 */
export const UPDATE_EVERY_DAYS = 7;

export interface CourseworkRow {
  id: string;
  kind: CourseworkItem['kind'];
  title: string;
  course_name: string | null;
  course_code: string | null;
  section: string | null;
  due_at: string;
  all_day: boolean;
  done_at: string | null;
}

export const COURSEWORK_COLUMNS = 'id, kind, title, course_name, course_code, section, due_at, all_day, done_at';

export function rowToCoursework(row: CourseworkRow): CourseworkItem {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    courseName: row.course_name,
    courseCode: row.course_code,
    section: row.section,
    dueAt: Date.parse(row.due_at),
    allDay: row.all_day,
    doneAt: row.done_at === null ? null : Date.parse(row.done_at),
  };
}

/** "420-SF3-RE" and "420SF3RE" are one course: Omnivox writes both. */
const plainCode = (code: string | null) => (code ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
/** "00001" and "1" are one section. */
const plainSection = (section: string | null) => (section ?? '').trim().toLowerCase().replace(/^0+(?=.)/, '');

export interface CourseworkClass {
  name: string;
  /** A key of CLASS_COLORS. None for a community, which is not a class. */
  color: string | null;
}

/**
 * The class on the student's own schedule this belongs to, so it wears the
 * name and colour they know. A course with two sections on one schedule (a
 * lecture and a lab) prefers the same section. Not found: Omnivox's name.
 */
export function classOf(item: CourseworkItem, classes: readonly ClassMeeting[]): CourseworkClass {
  if (item.kind === 'event') return { name: item.courseName ?? 'Community', color: null };
  if (item.kind === 'calendar') return { name: 'Academic calendar', color: null };
  const code = plainCode(item.courseCode);
  const sameCode = code ? classes.filter((c) => plainCode(c.courseCode) === code) : [];
  const name = normalizeClassName(item.courseName ?? '');
  const match =
    sameCode.find((c) => plainSection(c.section) === plainSection(item.section)) ??
    sameCode[0] ??
    // Only a class without a code can be matched by name: two codes that differ are two courses.
    (name ? classes.find((c) => (!code || !c.courseCode) && normalizeClassName(c.name) === name) : undefined);
  if (match) return { name: match.name, color: match.color };
  const fallback = item.courseName ?? item.courseCode ?? 'Class';
  return { name: fallback, color: colorForClass(fallback) };
}

/**
 * The day it is due. An all-day test is stored as midnight in Montreal, so its
 * day is read there: in Vancouver that instant is still the evening before.
 */
export function dueDate(item: CourseworkItem, zone: string): DateKey {
  return epochToZoned(item.dueAt, item.allDay ? DEFAULT_TIME_ZONE : zone).date;
}

/** The highest number of days worth counting. Further away, the month says more. */
const COUNT_DAYS = 14;

/**
 * "Today", "Tomorrow", "in 5 days". Counts calendar days, not blocks of 24 hours.
 * Further than two weeks away it is the month: the chip in front has only the day.
 */
export function dueLabel(item: CourseworkItem, now: number, zone: string): string {
  const date = dueDate(item, zone);
  const days = daysBetween(todayIn(zone, now), date);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'Yesterday';
  if (Math.abs(days) > COUNT_DAYS) return formatDateKey(date, 'month');
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
}

/** Today and tomorrow: worth a second look. */
export function isDueSoon(item: CourseworkItem, now: number, zone: string): boolean {
  const days = daysBetween(todayIn(zone, now), dueDate(item, zone));
  return days === 0 || days === 1;
}

function isPast(item: CourseworkItem, now: number, zone: string): boolean {
  return item.allDay ? daysBetween(todayIn(zone, now), dueDate(item, zone)) < 0 : item.dueAt < now;
}

const byDate = (a: CourseworkItem, b: CourseworkItem) => a.dueAt - b.dueAt || a.title.localeCompare(b.title);

/** Not done and not past, soonest first. An all-day test stays until its day is over. */
export function upcoming(items: readonly CourseworkItem[], now: number, zone: string): CourseworkItem[] {
  return items.filter((i) => i.doneAt === null && !isPast(i, now, zone)).sort(byDate);
}

/** Ticked off before its day, the last one first. Once that day is over it is under Previous. */
export function finished(items: readonly CourseworkItem[], now: number, zone: string): CourseworkItem[] {
  return items.filter((i) => i.doneAt !== null && !isPast(i, now, zone)).sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0));
}

/** How far back Previous goes. The database keeps 30 days. */
export const PREVIOUS_DAYS = 14;

/** What is over, ticked or not, by date like Omnivox's own list. */
export function previous(items: readonly CourseworkItem[], now: number, zone: string): CourseworkItem[] {
  const from = addDays(todayIn(zone, now), -PREVIOUS_DAYS);
  return items.filter((i) => isPast(i, now, zone) && dueDate(i, zone) >= from).sort(byDate);
}

export interface CourseworkGroup {
  title: 'This week' | 'Next week' | 'Later';
  items: CourseworkItem[];
}

/** Weeks start on Monday, so a test on Sunday is still this week. Empty groups are left out. */
export function byWeek(items: readonly CourseworkItem[], now: number, zone: string): CourseworkGroup[] {
  const nextWeek = addDays(startOfWeek(todayIn(zone, now)), 7);
  const later = addDays(nextWeek, 7);
  const groups: CourseworkGroup[] = [
    { title: 'This week', items: [] },
    { title: 'Next week', items: [] },
    { title: 'Later', items: [] },
  ];
  for (const item of items) {
    // Date keys are YYYY-MM-DD, so they compare as text.
    const date = dueDate(item, zone);
    groups[date < nextWeek ? 0 : date < later ? 1 : 2].items.push(item);
  }
  return groups.filter((g) => g.items.length > 0);
}

/** Counts down to 0, when it is time for the next update. Null before the first one. */
export function daysToUpdate(sync: CourseworkSync, now: number): number | null {
  if (sync.lastOkAt === null) return null;
  const left = UPDATE_EVERY_DAYS - (now - sync.lastOkAt) / 86_400_000;
  return Math.min(UPDATE_EVERY_DAYS, Math.max(0, Math.ceil(left)));
}

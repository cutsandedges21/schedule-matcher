// src/domain/omnivoxSchedule.ts
//
// The class schedule Omnivox has, next to the one the student has here. Theirs
// wins wherever it says more: a name they changed, a class they added by hand.
import { meetingToExtracted } from './mappers';
import { mergeAcrossDays } from './mergeDays';
import { normalizeClassName, plainCode } from './text';
import type { ClassMeeting, ExtractedClass } from './types';

export interface FoundSchedule {
  /** Omnivox's own: "20271" is winter 2027. */
  term: string;
  classes: ExtractedClass[];
  /** Lines with a time in them that could not be read. */
  missed: number;
}

/**
 * One class as it should be. By hand and not with schema.ts: every page looks at
 * this, and that would bring a whole library along.
 */
function isClass(value: unknown): value is ExtractedClass {
  const c = (value ?? {}) as Record<string, unknown>;
  const minute = (m: unknown) => Number.isInteger(m) && (m as number) >= 0 && (m as number) <= 1440;
  return (
    typeof c.name === 'string' && c.name.trim() !== '' &&
    ['instructor', 'room', 'courseCode', 'section'].every((field) => c[field] === null || typeof c[field] === 'string') &&
    Array.isArray(c.days) && c.days.length > 0 && c.days.every((d) => Number.isInteger(d) && d >= 1 && d <= 7) &&
    minute(c.startMinute) && minute(c.endMinute) && (c.endMinute as number) > (c.startMinute as number)
  );
}

/** What the database holds, checked. Null when there is nothing to show. */
export function readFound(value: unknown): FoundSchedule | null {
  const { term, classes, missed } = (value ?? {}) as { term?: unknown; classes?: unknown; missed?: unknown };
  if (typeof term !== 'string' || !Array.isArray(classes)) return null;
  const good = classes.filter(isClass);
  if (good.length === 0) return null;
  return { term, classes: mergeAcrossDays(good), missed: (typeof missed === 'number' ? missed : 0) + classes.length - good.length };
}

const SEASONS: Record<string, string> = { 1: 'Winter', 2: 'Summer', 3: 'Fall' };
export function termName(term: string): string {
  const season = SEASONS[term.slice(4)];
  return season ? `${season} ${term.slice(0, 4)}` : 'New';
}

/** The other way round, from the name a college calendar gives a term. */
export function termCode(name: string): string | null {
  const [, season, year] = /^(\w+) (\d{4})$/.exec(name) ?? [];
  const code = Object.keys(SEASONS).find((key) => SEASONS[key] === season);
  return code ? `${year}${code}` : null;
}

function sameCourse(a: ExtractedClass, b: ExtractedClass): boolean {
  const [one, two] = [plainCode(a.courseCode), plainCode(b.courseCode)];
  return one && two ? one === two : normalizeClassName(a.name) === normalizeClassName(b.name);
}

/** What the student is asked to check: Omnivox's classes, with their own names and their own additions. */
export function toCheck(found: FoundSchedule, mine: readonly ClassMeeting[]): ExtractedClass[] {
  const own = mine.map(meetingToExtracted);
  const classes = found.classes.map((c) => ({ ...c, name: own.find((o) => sameCourse(o, c))?.name ?? c.name }));
  // Without a course code it was typed in: a gym hour, a job. Omnivox does not know those.
  const added = own.filter((o) => !o.courseCode && !found.classes.some((c) => sameCourse(o, c)));
  return [...classes, ...added];
}

/** Every meeting on its own, so two ways to group the same week are equal. */
const slots = (classes: readonly ExtractedClass[]) =>
  classes
    .flatMap((c) => c.days.map((day) => [normalizeClassName(c.name), day, c.startMinute, c.endMinute, normalizeClassName(c.room ?? '').replace(/^classroom /, '')].join('|')))
    .sort()
    .join('\n');

/** Whether Omnivox has anything the student's schedule does not say already. */
export function isNews(found: FoundSchedule, mine: readonly ClassMeeting[]): boolean {
  return slots(toCheck(found, mine)) !== slots(mine.map(meetingToExtracted));
}

// src/domain/classTerms.ts
//
// Which term a saved timetable belongs to, and whether to show it. A timetable
// has no dates on it, only the day it was last saved: saved before a term
// ended, it is that term's, and it never shows again once the term is over.
// One saved after that is the next term's, and shows from the college's
// `show_from`, a few days before classes start.
//
// The database follows the same rule (migration 0036, private.schedule_is_old).
import type { TermDates } from './schoolCalendar';
import type { ClassMeeting } from './types';
import type { DateKey } from './zonedTime';

/** One row of `school_terms`. */
export interface CollegeTerm extends TermDates {
  school: string;
  name: string;
}

export type Standing =
  /** `startsOn` is set while next term's classes show but have not started. */
  | { kind: 'shown'; startsOn: DateKey | null }
  /** Next term's classes, saved before they are due to show. */
  | { kind: 'waiting'; from: DateKey | null }
  /** A finished term's classes. `due` once next term's should be in. */
  | { kind: 'old'; from: DateKey | null; due: boolean };

const SHOWN: Standing = { kind: 'shown', startsOn: null };

/**
 * A college's terms. Any other student goes by the widest version of the terms
 * every college has: over once all of them are over, on once one is back.
 */
export function termsFor(school: string | null, all: readonly CollegeTerm[]): CollegeTerm[] {
  const own = all.filter((t) => t.school === school);
  if (own.length > 0) return own;
  const colleges = new Set(all.map((t) => t.school)).size;
  return [...new Set(all.map((t) => t.name))].flatMap((name) => {
    const same = all.filter((t) => t.name === name);
    if (same.length < colleges) return [];
    const until = same.flatMap((t) => t.breakUntil ?? []).sort();
    return [
      {
        school: '',
        name,
        firstDay: same.map((t) => t.firstDay).sort()[0],
        lastDay: same.map((t) => t.lastDay).sort()[same.length - 1],
        breakUntil: until[0] ?? null,
        showFrom: same.map((t) => t.showFrom ?? t.firstDay).sort()[0],
      },
    ];
  });
}

/** The day these classes were last saved. Saving writes all of them again. */
function savedOn(classes: readonly ClassMeeting[]): DateKey | null {
  return classes.flatMap((c) => c.savedOn ?? []).sort().pop() ?? null;
}

export function standingOf(classes: readonly ClassMeeting[], terms: readonly TermDates[], today: DateKey): Standing {
  const saved = savedOn(classes);
  const inOrder = [...terms].sort((a, b) => a.firstDay.localeCompare(b.firstDay));
  const ended = inOrder.filter((t) => t.lastDay < today).pop();
  if (!ended || saved === null) return SHOWN;

  const next = inOrder.find((t) => t.firstDay > ended.lastDay);
  const opens = next ? (next.showFrom ?? next.firstDay) : null;
  // With no next term in the table, its classes are due when the known break is over.
  const open = opens !== null ? today >= opens : ended.breakUntil === null || today > ended.breakUntil;
  const from = open ? null : opens;

  if (saved <= ended.lastDay) return { kind: 'old', from, due: open };
  if (!open) return { kind: 'waiting', from };
  return { kind: 'shown', startsOn: next && today < next.firstDay ? next.firstDay : null };
}

/** The classes to show today: all of them, or none. */
export function shownClasses(classes: readonly ClassMeeting[], terms: readonly TermDates[], today: DateKey): ClassMeeting[] {
  return standingOf(classes, terms, today).kind === 'shown' ? [...classes] : [];
}

/** Whether the classes shown today also belong on `date`, in the past or next term. */
export function runOn(date: DateKey, classes: readonly ClassMeeting[], terms: readonly TermDates[], today: DateKey): boolean {
  if (standingOf(classes, terms, today).kind !== 'shown') return false;
  if (date > today) return standingOf(classes, terms, date).kind !== 'old';
  return !terms.some((t) => t.lastDay < today && date <= t.lastDay);
}

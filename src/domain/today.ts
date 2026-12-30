// src/domain/today.ts
//
// What Home says in one line: free till when, or busy till when. Classes and
// the plans you said yes to go into the same list, because "Free till 2:30" is
// wrong if you told four people you would be at the library at one.
import type { ClassDay } from './schoolCalendar';
import type { ClassMeeting } from './types';

export interface DayItem {
  key: string;
  kind: 'class' | 'plan';
  title: string;
  /** Room or place. */
  where: string | null;
  startMinute: number;
  endMinute: number;
  /** A CLASS_COLORS key; plans have none. */
  color: string | null;
  href: string | null;
}

/**
 * The classes that run on a date: none on a day off, and another weekday's on a
 * day the college says "Monday schedule".
 */
export function classItems(
  classes: readonly ClassMeeting[],
  weekday: number,
  exception: ClassDay | null
): DayItem[] {
  if (exception && exception.weekday === null) return [];
  const runs = exception?.weekday ?? weekday;
  return classes
    .filter((c) => c.days.includes(runs))
    .map((c) => ({
      key: `class-${c.id}`,
      kind: 'class' as const,
      title: c.name,
      where: c.room,
      startMinute: c.startMinute,
      endMinute: c.endMinute,
      color: c.color,
      href: null,
    }));
}

export type DayStatus =
  /** `until` runs through anything back to back, so it is when you are actually out. */
  | { kind: 'busy'; item: DayItem; until: number }
  /** `next` is null once nothing is left today; `started` says whether anything was on. */
  | { kind: 'free'; next: DayItem | null; started: boolean };

export function dayStatus(items: readonly DayItem[], minute: number): DayStatus {
  const sorted = [...items].sort((a, b) => a.startMinute - b.startMinute || a.endMinute - b.endMinute);
  const item = sorted.find((i) => i.startMinute <= minute && minute < i.endMinute);

  if (item) {
    let until = item.endMinute;
    for (const other of sorted) {
      if (other.startMinute <= until && other.endMinute > until) until = other.endMinute;
    }
    return { kind: 'busy', item, until };
  }

  return {
    kind: 'free',
    next: sorted.find((i) => i.startMinute > minute) ?? null,
    started: sorted.some((i) => i.endMinute <= minute),
  };
}

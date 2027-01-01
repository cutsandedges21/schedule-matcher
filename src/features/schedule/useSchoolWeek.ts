// src/features/schedule/useSchoolWeek.ts
import { standingOf, type Standing } from '@/domain/classTerms';
import { BREAK_SWITCH } from '@/domain/classDays';
import { useMyTerms } from '@/features/school/useMyTerms';
import { useAuth } from '@/features/auth/AuthProvider';
import { listMyClassDays } from '@/features/school/api';
import {
  breakAround,
  buildWeek,
  classesInWeek,
  shownWeekStart,
  type Break,
  type SchoolWeek,
} from '@/domain/schoolWeek';
import type { ClassMeeting } from '@/domain/types';
import { addDays, TIME_ZONE, startOfWeek, todayIn, type DateKey } from '@/domain/zonedTime';
import { useAsyncData } from '@/lib/useAsyncData';
import { useNow } from '@/lib/useNow';

/**
 * Nearly a year, so a return date can be told from the end of what the
 * calendar knows. The database answers for 366 days at most.
 */
const DAYS_ASKED = 350;

export function schoolWeekDates(today: DateKey): { from: DateKey; to: DateKey } {
  const from = addDays(startOfWeek(today), -7);
  return { from, to: addDays(from, DAYS_ASKED) };
}

export interface MySchoolWeek {
  today: DateKey;
  week: SchoolWeek;
  /**
   * The break the student is in. Null in an ordinary week, on a single day
   * off, and in the last days of a break once this week has classes in it.
   */
  onBreak: Break | null;
  /** Whether these classes are this term's. Last term's do not show. */
  standing: Standing;
  /** True until the calendar has answered once. */
  loading: boolean;
}

/**
 * The student's own week: their college's calendar and their own term dates
 * and break switch, already combined by the database. If the calendar cannot
 * be read, every day comes back as an ordinary one.
 */
export function useSchoolWeek(saved: readonly ClassMeeting[]): MySchoolWeek {
  const { profile } = useAuth();
  const today = todayIn(TIME_ZONE, useNow());
  const { terms, ownCollege, loading: termsLoading } = useMyTerms();
  const standing = standingOf(saved, terms, today);
  const classes = standing.kind === 'shown' ? saved : [];
  const monday = shownWeekStart(today, classes);

  // From the week before, so a break is still a break on its last days. Not
  // from `monday`: that can move once the classes arrive, and asking again
  // would show them for a moment in the middle of a break.
  const { from, to } = schoolWeekDates(today);
  const days = useAsyncData(
    () => listMyClassDays(from, to),
    [from, profile?.school],
    '',
    `calendar:${profile?.school}:${from}:${to}`
  );
  const exceptions = days.data ?? [];
  const week = buildWeek(monday, exceptions);

  const start = today > monday ? today : monday;
  const classesLeft = classesInWeek(classes, week.filter((day) => day.date >= start)).length > 0;

  const found = classesLeft ? null : breakAround(start, exceptions, { from, to });
  // The day other colleges are back says nothing about theirs.
  const known = ownCollege || found?.reason === BREAK_SWITCH;

  return {
    today,
    week,
    onBreak: found && !known ? { ...found, backOn: null } : found,
    standing,
    loading: (days.loading && days.data === undefined) || termsLoading,
  };
}

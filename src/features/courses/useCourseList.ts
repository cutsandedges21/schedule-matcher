// src/features/courses/useCourseList.ts
import type { CourseList } from '@/domain/courseList';
import { termCode } from '@/domain/omnivoxSchedule';
import { currentOrNextTerm } from '@/domain/schoolCalendar';
import { TIME_ZONE, todayIn } from '@/domain/zonedTime';
import { useAuth } from '@/features/auth/AuthProvider';
import { listSchoolTerms } from '@/features/school/api';
import type { RememberedKey } from '@/lib/remembered';
import { useAsyncData } from '@/lib/useAsyncData';
import { useNow } from '@/lib/useNow';
import { COURSE_LISTS, loadCourseList } from './lists';

/** The colleges somebody keeps a course list for. */
const COLLEGES: Record<string, string> = { vanier: 'Vanier', dawson: 'Dawson' };
export const keepsCourseList = (school: string | null): school is string => school !== null && Object.hasOwn(COLLEGES, school);

export const collegeTermsKey = (school: string): RememberedKey => `calendar:college:${school}`;

export interface Courses {
  /** "Dawson" */
  college: string;
  /** "Winter 2027" */
  term: string;
  load: () => Promise<CourseList>;
}

/** The list to pick classes from, or why there is none. */
export type CourseListNow = { courses: Courses; why: null } | { courses: null; why: string };

const none = (why: string): CourseListNow => ({ courses: null, why });

/** The student's own college's course list, for the semester under way or the next one. */
export function useCourseList(): CourseListNow {
  const school = useAuth().profile?.school ?? null;
  const kept = keepsCourseList(school);
  const today = todayIn(TIME_ZONE, useNow());
  const { data: terms } = useAsyncData(
    () => (kept ? listSchoolTerms(school) : Promise.resolve([])),
    [school],
    '',
    kept ? collegeTermsKey(school) : undefined
  );

  if (!kept) return none('Only Vanier and Dawson have a course list in the app, so type this one in.');
  const college = COLLEGES[school];
  if (!terms) return none(`${college}’s course list is not here right now, so type this one in.`);
  const term = currentOrNextTerm(terms, today);
  if (!term) return none(`${college}’s next course list is not out yet, so type this one in.`);
  const code = termCode(term.name);
  const list = COURSE_LISTS.find((l) => l.school === school && l.term === code);
  if (!list) return none(`${college}’s course list for ${term.name} is not out yet, so type this one in.`);
  return { courses: { college, term: term.name, load: () => loadCourseList(list) }, why: null };
}

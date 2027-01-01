// src/features/school/useMyTerms.ts
import { useAuth } from '@/features/auth/AuthProvider';
import { termsFor, type CollegeTerm } from '@/domain/classTerms';
import { addDays, TIME_ZONE, todayIn, type DateKey } from '@/domain/zonedTime';
import type { RememberedKey } from '@/lib/remembered';
import { useAsyncData } from '@/lib/useAsyncData';
import { useNow } from '@/lib/useNow';
import { getTermSettings, listCollegeTerms } from './api';

export interface MyTerms {
  /** What decides whether the student's classes show. */
  terms: readonly CollegeTerm[];
  /** False for a student whose own college has no dates in the app. */
  ownCollege: boolean;
}

const NONE: MyTerms = { terms: [], ownCollege: true };
/** As in the database: this long after their last day, a student's own dates are stale. */
const OWN_DATES_LAST = 90;

export function myTermsKey(school: string | null, today: DateKey): RememberedKey {
  return `calendar:terms:${school}:${today}`;
}

export async function loadMyTerms(userId: string, school: string | null, today: DateKey): Promise<MyTerms> {
  const [all, own] = await Promise.all([listCollegeTerms(), getTermSettings(userId).catch(() => null)]);
  const ownCollege = all.some((t) => t.school === school);
  const terms = termsFor(school, all);
  if (!own?.firstDay || !own.lastDay || today > addDays(own.lastDay, OWN_DATES_LAST)) return { terms, ownCollege };
  // Dates they typed in themselves win: a term of theirs is not over before they say so.
  const { firstDay, lastDay } = own;
  if (firstDay <= today && today <= lastDay) return { terms: terms.filter((t) => t.lastDay < firstDay), ownCollege };
  return { terms, ownCollege };
}

/** The terms the student's own classes go by. Nothing is known until it has loaded, or if it cannot be. */
export function useMyTerms(): MyTerms & { loading: boolean } {
  const { session, profile } = useAuth();
  const userId = session?.user.id ?? '';
  const school = profile?.school ?? null;
  const today = todayIn(TIME_ZONE, useNow());
  const { data, loading } = useAsyncData(
    () => loadMyTerms(userId, school, today),
    [userId, school, today],
    '',
    myTermsKey(school, today)
  );
  return { ...(data ?? NONE), loading: loading && data === undefined };
}

// src/features/compare/useGroupSchedules.ts
import { supabase } from '@/lib/supabase';
import type { RememberedKey } from '@/lib/remembered';
import { useAsyncData } from '@/lib/useAsyncData';
import { rowToMeeting, type ClassRow } from '@/domain/mappers';
import type { ClassMeeting } from '@/domain/types';

export type SchedulesByUser = Record<string, ClassMeeting[]>;

const NOBODY: SchedulesByUser = {};
const COULD_NOT_LOAD = 'Could not load these schedules. Check your connection and try again.';

export async function loadGroupSchedules(ids: readonly string[]): Promise<SchedulesByUser> {
  if (ids.length === 0) return NOBODY;
  const { data, error } = await supabase
    .from('classes')
    .select('id, user_id, name, instructor, room, course_code, section, days, start_minute, end_minute, color, sort_order')
    .in('user_id', ids)
    .order('sort_order');
  if (error) throw new Error(COULD_NOT_LOAD);

  const grouped: SchedulesByUser = {};
  for (const id of ids) grouped[id] = [];
  for (const row of (data ?? []) as ClassRow[]) {
    (grouped[row.user_id] ??= []).push(rowToMeeting(row));
  }
  return grouped;
}

/** The same people in any order are the same group. */
export function groupKey(ids: readonly string[]): RememberedKey {
  return `classes:group:${[...ids].sort().join(',')}`;
}

/**
 * Every selected member's schedule in one round trip, keyed by user id.
 *
 * Callers only ever pass ids drawn from the viewer's accepted-friends list, so
 * `classes_select` returns every row asked for; there is no "is this person
 * hiding from me" case to disambiguate here the way ComparePage has to. An id
 * missing from the result map genuinely has no classes saved.
 */
export function useGroupSchedules(userIds: string[]) {
  // Depend on a stable string, not the array identity: a caller that rebuilds
  // the id array every render would otherwise re-fetch on every render.
  const key = groupKey(userIds);
  const { data, loading, error } = useAsyncData(() => loadGroupSchedules(userIds), [key], COULD_NOT_LOAD, key);
  return { byUser: data ?? NOBODY, loading, error };
}

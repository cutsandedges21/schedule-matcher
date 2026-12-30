// src/features/friends/friendSchedule.ts
import { supabase } from '@/lib/supabase';
import type { RememberedKey } from '@/lib/remembered';
import {
  PROFILE_COLUMNS,
  rowToMeeting,
  rowToProfile,
  type ClassRow,
  type ProfileRow,
} from '@/domain/mappers';
import type { ClassMeeting, Profile } from '@/domain/types';
import { areFriends } from './useFriends';

export type FriendSchedule =
  | { status: 'not-found' }
  | { status: 'not-friends'; profile: Profile }
  | { status: 'ready'; profile: Profile; classes: ClassMeeting[] };

const COULD_NOT_LOAD = 'Could not load that schedule. Check your connection and try again.';

export function friendScheduleKey(username: string): RememberedKey {
  return `friends:schedule:${username}`;
}

export async function loadFriendSchedule(viewerId: string, username: string): Promise<FriendSchedule> {
  const { data: profileRow, error: profileError } = await supabase
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .eq('username', username)
    .maybeSingle();
  if (profileError) throw new Error(COULD_NOT_LOAD);
  if (!profileRow) return { status: 'not-found' };

  const profile = rowToProfile(profileRow as ProfileRow);

  // `profiles` is world-readable but `classes` is friends-only under RLS —
  // a stranger's profile loads fine while their classes query silently
  // returns []. Check friendship explicitly so we can tell "not friends"
  // apart from "friend genuinely has no schedule yet".
  if (profile.id !== viewerId && !(await areFriends(viewerId, profile.id))) {
    return { status: 'not-friends', profile };
  }

  const { data: classRows, error: classError } = await supabase
    .from('classes')
    .select('id, user_id, name, instructor, room, course_code, section, days, start_minute, end_minute, color, sort_order')
    .eq('user_id', profile.id)
    .order('sort_order');
  if (classError) throw new Error(COULD_NOT_LOAD);

  return { status: 'ready', profile, classes: ((classRows ?? []) as ClassRow[]).map(rowToMeeting) };
}

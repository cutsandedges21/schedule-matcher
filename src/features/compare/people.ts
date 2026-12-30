// src/features/compare/people.ts
import type { ClassMeeting, Profile } from '@/domain/types';

export interface ComparePerson {
  id: string;
  /** "You" for the viewer, a first name or username for everyone else. */
  name: string;
  /** For the avatar, whose colour is picked from it. */
  username: string;
  classes: ClassMeeting[];
}

/** "Sam" from "Sam Tran", or the username of somebody who never set a name. */
export function shortName(profile: Pick<Profile, 'displayName' | 'username'>): string {
  return profile.displayName?.trim().split(/\s+/)[0] || profile.username;
}

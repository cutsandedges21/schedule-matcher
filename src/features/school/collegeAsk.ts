// src/features/school/collegeAsk.ts
//
// Accounts made before sign-up asked for a college have none. They are asked
// when they next open the app. The app has dates for two colleges, so someone
// at another one can say so, and is not asked again on this device.
import type { Profile } from '@/domain/types';
import { DEFAULT_SCHOOL_ID, schoolById } from '@/domain/schools';

const key = (userId: string) => `sm:college-not-listed:${userId}`;

/** For private windows where storage throws: at least not on every screen. */
const saidSo = new Set<string>();

export function needsCollege(profile: Profile): boolean {
  if (schoolById(profile.school).id !== DEFAULT_SCHOOL_ID || saidSo.has(profile.id)) return false;
  try {
    return localStorage.getItem(key(profile.id)) !== '1';
  } catch {
    return true;
  }
}

export function collegeNotListed(userId: string): void {
  saidSo.add(userId);
  try {
    localStorage.setItem(key(userId), '1');
  } catch {
    /* see saidSo */
  }
}

// src/features/compare/lastGroup.ts
import { pretending } from '@/lib/pretend';

const KEY = 'sm:compare-with';

/** Storage throws in some private windows. Forgetting the group costs a few taps, so it fails quietly. */
export function recallGroup(): string[] {
  // The tutorial's friends are examples. The student's own group stays as it was.
  if (pretending()) return [];
  try {
    return (localStorage.getItem(KEY) ?? '').split(',').filter(Boolean);
  } catch {
    return [];
  }
}

export function rememberGroup(usernames: string[]): void {
  if (pretending()) return;
  try {
    if (usernames.length > 0) localStorage.setItem(KEY, usernames.join(','));
    else localStorage.removeItem(KEY);
  } catch {
    /* see recallGroup */
  }
}

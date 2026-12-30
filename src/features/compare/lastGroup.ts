// src/features/compare/lastGroup.ts
const KEY = 'sm:compare-with';

/** Storage throws in some private windows. Forgetting the group costs a few taps, so it fails quietly. */
export function recallGroup(): string[] {
  try {
    return (localStorage.getItem(KEY) ?? '').split(',').filter(Boolean);
  } catch {
    return [];
  }
}

export function rememberGroup(usernames: string[]): void {
  try {
    if (usernames.length > 0) localStorage.setItem(KEY, usernames.join(','));
    else localStorage.removeItem(KEY);
  } catch {
    /* see recallGroup */
  }
}

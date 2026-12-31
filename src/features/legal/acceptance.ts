// src/features/legal/acceptance.ts
//
// Who has accepted the documents as they are worded now. The database knows for
// certain (0032_policy_acceptances.sql). This device remembers it as well, so
// that opening the app does not wait for the answer every time.
import { LEGAL_VERSION } from './LegalLayout';

const key = (userId: string) => `sm:accepted:${userId}`;

/** Also for private windows where storage throws, and for a day the question got no answer. */
const settled = new Set<string>();

export function hasAccepted(userId: string): boolean {
  if (settled.has(userId)) return true;
  try {
    return localStorage.getItem(key(userId)) === LEGAL_VERSION;
  } catch {
    return false;
  }
}

export function rememberAccepted(userId: string): void {
  settled.add(userId);
  try {
    localStorage.setItem(key(userId), LEGAL_VERSION);
  } catch {
    /* see settled */
  }
}

/** Could not ask, so they go on for now. The app asks again the next time it is opened. */
export function askLater(userId: string): void {
  settled.add(userId);
}

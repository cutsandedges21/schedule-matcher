// src/features/auth/redirect.ts
//
// Preserves the page a signed-out (or not-yet-onboarded) user was trying to
// reach — e.g. an invite link — across the Google OAuth round trip and the
// /onboarding detour. React Router state does not survive the OAuth leg
// (the tab fully navigates to Google and back), so sessionStorage is the
// only mechanism that does.
//
// Every access is guarded because a browser set to block site data throws on
// touching storage at all, and RequireAuth calls this on every screen. Losing
// the way back is fine; an app that will not open is not.

const KEY = 'schedule-matcher:pending-redirect';

/** Remember `path` as the place to return to once auth/onboarding finishes. */
export function rememberRedirect(path: string) {
  if (path && path !== '/' && path !== '/login' && path !== '/onboarding') {
    try {
      sessionStorage.setItem(KEY, path);
    } catch {
      /* they land on Home instead */
    }
  }
}

/** Read the pending redirect without clearing it (safe to call repeatedly). */
export function peekRedirect(): string {
  try {
    const path = sessionStorage.getItem(KEY);
    return path && path.startsWith('/') ? path : '/';
  } catch {
    return '/';
  }
}

/** Read and clear the pending redirect — call this once it has been used. */
export function consumeRedirect(): string {
  const path = peekRedirect();
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* nothing was stored */
  }
  return path;
}

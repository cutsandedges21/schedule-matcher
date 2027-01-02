// src/lib/newVersion.ts

const LAST_RELOAD = 'sm:new-version';
/** Two reloads closer than this would be a loop, not an update. */
const AGAIN_MS = 60_000;
/** A page that is still here by then was kept: the browser asked about unsaved changes. */
const STAYED_MS = 10_000;

/** True when the site no longer starts with the code this page started with. */
async function isOld(): Promise<boolean> {
  const mine = document.querySelector('script[type="module"][src]')?.getAttribute('src');
  if (!mine || !navigator.onLine) return false;
  const now = await fetch('/', { cache: 'no-store' });
  return now.ok && !(await now.text()).includes(mine);
}

/** False too when the browser keeps nothing: then we could not tell a loop. */
function firstReload(): boolean {
  try {
    const last = Number(sessionStorage.getItem(LAST_RELOAD));
    if (Date.now() - last < AGAIN_MS) return false;
    sessionStorage.setItem(LAST_RELOAD, String(Date.now()));
    return true;
  } catch {
    return false;
  }
}

/**
 * For code that is fetched when a student opens something. Each update of the
 * site replaces those files, so an app that was already open asks for one that
 * is gone. It then starts again with the new version, at the address the student
 * was going to. Any other failure is passed on as it was.
 */
export function orNewVersion<T>(load: () => Promise<T>): () => Promise<T> {
  return () =>
    load().catch(async (error: unknown) => {
      if (!(await isOld().catch(() => false)) || !firstReload()) throw error;
      window.location.reload();
      // Whoever waits keeps waiting: the page is about to go.
      return new Promise<never>((_, stayed) => setTimeout(() => stayed(error), STAYED_MS));
    });
}

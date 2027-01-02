// src/components/FetchAhead.tsx
import { useEffect } from 'react';
import { useAuth } from '@/features/auth/AuthProvider';
import { fetchPages } from '@/lib/lazyPage';

/** Long enough for the screen the student opened to have finished its own requests. */
const AFTER_MS = 1200;

/** Gets the other screens ready while the student looks at the first one. */
export default function FetchAhead() {
  const { session, profile } = useAuth();
  const userId = session?.user.id;
  const school = profile?.school ?? null;
  const ready = Boolean(userId && profile);

  useEffect(() => {
    if (!ready || !userId || !navigator.onLine) return;
    // Somebody who asked their phone to save data pays for what they open, no more.
    if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
    let left = false;
    const timer = setTimeout(async () => {
      await fetchPages();
      if (left) return;
      // Gone after an update of the site, or no connection: then nothing is ready early.
      const ahead = await import('@/features/ahead').catch(() => null);
      if (ahead && !left) await ahead.fetchScreens(userId, school, () => left);
    }, AFTER_MS);
    return () => {
      left = true;
      clearTimeout(timer);
    };
  }, [ready, userId, school]);

  return null;
}

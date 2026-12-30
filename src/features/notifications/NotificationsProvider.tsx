// src/features/notifications/NotificationsProvider.tsx
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import { refreshPush } from '@/lib/push';
import { countUnread, syncReminders } from './api';

interface NotificationsValue {
  unread: number;
  /** Re-count now — after reading, dismissing, or any action that may notify. */
  refresh: () => Promise<void>;
  /** The list is open: the number goes at once, before the server has heard. */
  seen: () => void;
}

const NotificationsContext = createContext<NotificationsValue>({
  unread: 0,
  refresh: async () => {},
  seen: () => {},
});

export function useNotifications(): NotificationsValue {
  return useContext(NotificationsContext);
}

/** Matches the reminder window's resolution well enough: a 24 h notice a few minutes late is still a day early. */
const POLL_MS = 60_000;
const REMINDER_SYNC_MS = 5 * 60_000;

/**
 * One unread count for the whole app, so the bell in the phone top bar and the
 * one in the desktop header (both mounted, one hidden by CSS) share a poll
 * instead of running two.
 *
 * Polls only while the tab is visible and re-counts the moment it becomes
 * visible again — a home-screen PWA spends most of its life suspended, and
 * waking up to a stale badge reads as broken.
 *
 * A failure (offline, or the server without migration 0016) leaves the count
 * at its last value rather than surfacing an error: the badge is a hint, and
 * every screen that actually needs notifications reports its own errors.
 */
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { session, profile } = useAuth();
  const ready = Boolean(session && profile);
  const userId = session?.user.id;
  const navigate = useNavigate();
  const [unread, setUnread] = useState(0);
  const lastSync = useRef(0);
  /** So that a count asked for earlier cannot bring an old number back. */
  const asked = useRef(0);

  const refresh = useCallback(async () => {
    if (!ready) return;
    const mine = ++asked.current;
    try {
      const count = await countUnread();
      if (asked.current === mine) setUnread(count);
    } catch {
      /* keep the last known count — see the component comment */
    }
  }, [ready]);

  const seen = useCallback(() => {
    asked.current += 1;
    setUnread(0);
  }, []);

  useEffect(() => {
    if (!ready) {
      setUnread(0);
      return;
    }

    async function tick() {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastSync.current >= REMINDER_SYNC_MS) {
        lastSync.current = Date.now();
        await syncReminders();
      }
      await refresh();
    }

    void tick();
    const timer = setInterval(() => void tick(), POLL_MS);
    const onVisible = () => void tick();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [ready, refresh]);

  // Not on every tab focus: once per open is enough for a subscription to stay fresh.
  useEffect(() => {
    if (ready && userId) void refreshPush(userId);
  }, [ready, userId]);

  // A tapped notification while the app is open: public/sw.js sends the page
  // here, so it opens like any link instead of loading the whole app again.
  useEffect(() => {
    if (!ready || !('serviceWorker' in navigator)) return;
    const worker = navigator.serviceWorker;
    function onMessage(event: MessageEvent) {
      const path: unknown = event.data?.open;
      if (typeof path === 'string' && /^\/(?!\/)/.test(path)) navigate(path);
    }
    worker.addEventListener('message', onMessage);
    return () => worker.removeEventListener('message', onMessage);
  }, [ready, navigate]);

  return (
    <NotificationsContext.Provider value={{ unread, refresh, seen }}>{children}</NotificationsContext.Provider>
  );
}

// src/features/tour/TourHost.tsx
import { createContext, Fragment, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import { hasCoursework } from '@/features/coursework/api';
import { pretend } from '@/lib/pretend';
import Spinner from '@/components/Spinner';
import type { ExampleWeek } from './exampleWeek';

type TourCode = typeof import('./Tour');

interface Run {
  /** Where they were going. The tutorial ends there. */
  returnTo: string;
  /** Straight after signing up, rather than from Settings. */
  fresh: boolean;
}

interface TourValue {
  /** False when the code would not load. They then go on to `returnTo`. */
  start: (run: Run) => Promise<boolean>;
  /** Fetches the code, so that starting does not have to wait for it. */
  preload: () => void;
}

const TourContext = createContext<TourValue | null>(null);

/** Null outside the app proper, where there is nothing to be shown around. */
export function useTour(): TourValue | null {
  return useContext(TourContext);
}

/** For this tab only: a reload carries on, and closing the app ends it. */
const KEY = 'sm:tour';
type Saved = Run & { at: string };

function readSaved(): Saved | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Saved | null;
    return saved && typeof saved.returnTo === 'string' && typeof saved.at === 'string' ? saved : null;
  } catch {
    return null;
  }
}

function save(saved: Saved | null): void {
  try {
    if (saved) sessionStorage.setItem(KEY, JSON.stringify(saved));
    else sessionStorage.removeItem(KEY);
  } catch {
    /* Private windows can refuse. A reload then starts in the real app. */
  }
}

let code: Promise<TourCode> | null = null;

function loadTour(): Promise<TourCode> {
  code ??= import('./Tour').catch((error: unknown) => {
    // Asked again next time, not remembered as missing.
    code = null;
    throw error;
  });
  return code;
}

/**
 * The tutorial, around the signed-in app. While it runs the app's own screens
 * are loaded again and show an example week (lib/pretend.ts), with the tutorial
 * on top. When it ends they are loaded once more, with the real one.
 */
export function TourHost({ children }: { children: ReactNode }) {
  const { session, profile, loading } = useAuth();
  const navigate = useNavigate();
  const [saved, setSaved] = useState<Saved | null>(readSaved);
  /** A reload in the middle of it. The real app would only flash by. */
  const [resuming, setResuming] = useState(saved !== null);
  const [running, setRunning] = useState<{ code: TourCode; week: ExampleWeek } | null>(null);
  const [resets, setResets] = useState(0);

  const end = useCallback(
    (to: string | null) => {
      pretend(null);
      save(null);
      if (to !== null) navigate(to, { replace: true });
      setRunning(null);
      setSaved(null);
      setResuming(false);
    },
    [navigate]
  );

  const start = useCallback(
    async (run: Run) => {
      try {
        await loadTour();
      } catch {
        // No connection. The app matters more than the tour of it.
        end(run.returnTo);
        return false;
      }
      setSaved({ ...run, at: 'welcome' });
      return true;
    },
    [end]
  );
  const preload = useCallback(() => void loadTour().catch(() => {}), []);
  const reset = useCallback(() => setResets((n) => n + 1), []);
  const setAt = useCallback((at: string) => setSaved((now) => now && { ...now, at }), []);

  useEffect(() => {
    if (saved) save(saved);
  }, [saved]);

  useEffect(() => {
    if (!saved || running || loading) return;
    // Signed out, or signed up only halfway: nobody to show around.
    if (!session || !profile) return end(resuming ? null : saved.returnTo);
    let cancelled = false;
    // Asked while the app is still the real one. Not knowing is not having it.
    Promise.all([loadTour(), hasCoursework().catch(() => false)]).then(
      ([tour, omnivox]) => {
        if (cancelled) return;
        const { week, pretend: example } = tour.prepare(profile, omnivox, saved.at);
        // Before the screens load again, so that not one of them asks the real server.
        pretend(example);
        navigate(tour.pathOf(week, saved.at), { replace: true });
        setRunning({ code: tour, week });
      },
      () => {
        if (!cancelled) end(saved.returnTo);
      }
    );
    return () => {
      cancelled = true;
    };
  }, [saved, running, loading, session, profile, resuming, navigate, end]);

  // Signed out in another tab.
  const signedOut = running !== null && !session;
  useEffect(() => {
    if (signedOut) end(null);
  }, [signedOut, end]);

  const value = useMemo(() => ({ start, preload }), [start, preload]);
  const Tour = running?.code.default;

  return (
    <TourContext.Provider value={value}>
      {resuming && !running ? <Spinner /> : <Fragment key={running ? `tour-${resets}` : 'app'}>{children}</Fragment>}
      {Tour && saved && (
        <Tour
          week={running.week}
          startAt={saved.at}
          fresh={saved.fresh}
          returnTo={saved.returnTo}
          onAt={setAt}
          onReset={reset}
          onEnd={end}
        />
      )}
    </TourContext.Provider>
  );
}

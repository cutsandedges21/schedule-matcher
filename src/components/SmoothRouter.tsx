// src/components/SmoothRouter.tsx
import { startTransition, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Router, UNSAFE_createBrowserHistory as createBrowserHistory, type Location, type NavigationType } from 'react-router-dom';
import { arrive } from '@/lib/arrive';
import { leave, lookAtScreen, type LastScreen } from '@/lib/leave';

interface Shown {
  action: NavigationType;
  location: Location;
}

/**
 * BrowserRouter, with a way of getting from one screen to the next: the old one
 * fades out while the parts of the new one rise into place. The bar at the
 * bottom is on both, so it stays and only its pill slides.
 *
 * Going back is left alone. The phone has its own animation for that swipe, and
 * the browser has already moved to where the page was scrolled.
 */
export default function SmoothRouter({ children }: { children: ReactNode }) {
  const [history] = useState(() => createBrowserHistory({ v5Compat: true }));
  const [shown, setShown] = useState<Shown>({ action: history.action, location: history.location });
  const pathname = useRef(history.location.pathname);
  /** Set while the next screen is being drawn. */
  const last = useRef<LastScreen | null>(null);

  useLayoutEffect(
    () =>
      history.listen(({ action, location }) => {
        const next: Shown = { action, location };
        const sameScreen = location.pathname === pathname.current;
        pathname.current = location.pathname;
        if (sameScreen) {
          // Not ahead of a new screen that is still on its way.
          if (last.current) setShown(next);
          else startTransition(() => setShown(next));
          return;
        }
        last.current = action === 'POP' ? null : lookAtScreen();
        setShown(next);
      }),
    [history]
  );

  useLayoutEffect(() => {
    const screen = last.current;
    last.current = null;
    if (!screen) return;
    leave(screen);
    arrive(document.querySelectorAll('#root main'), screen.known);
  }, [shown]);

  return (
    <Router location={shown.location} navigationType={shown.action} navigator={history}>
      {children}
    </Router>
  );
}

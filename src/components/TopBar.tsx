// src/components/TopBar.tsx
import { Link } from 'react-router-dom';
import Mark from './Mark';
import UtilityLinks from './UtilityLinks';

/**
 * The phone's counterpart to the desktop header's right-hand side: the three
 * destinations that are about you rather than about your week.
 *
 * Not sticky, on purpose. The schedule's day chips and week header are
 * `sticky top-0` already, and a second sticky bar would slide them underneath
 * it; this one scrolls away with the page instead.
 */
export default function TopBar() {
  return (
    <header className="flex items-center justify-between px-4 pb-1 pt-[max(0.75rem,env(safe-area-inset-top))] lg:hidden">
      <Link to="/" aria-label="Schedule Matcher, home" className="flex min-h-touch min-w-touch items-center">
        <Mark />
      </Link>
      <nav aria-label="Account">
        <UtilityLinks />
      </nav>
    </header>
  );
}

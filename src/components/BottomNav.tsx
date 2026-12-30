// src/components/BottomNav.tsx
import { NavLink, useLocation } from 'react-router-dom';
import { NAV_TABS, activeNavIndex } from '@/domain/navTabs';
import { usesSettingsNav } from '@/domain/settingsNav';
import SettingsTabs from './SettingsTabs';

export default function BottomNav() {
  const { pathname } = useLocation();

  return (
    // The nav itself lets taps through: only the bar is solid, and the fade
    // above it sits over content that is still being scrolled.
    <nav
      aria-label="Main"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-30 bg-gradient-to-t from-ground via-ground/80 to-transparent px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-10 lg:hidden"
    >
      <div className="pointer-events-auto mx-auto max-w-md rounded-full bg-raised p-1.5 transition-colors duration-200 motion-reduce:transition-none">
        {usesSettingsNav(pathname) ? <SettingsTabs /> : <MainTabs pathname={pathname} />}
      </div>
    </nav>
  );
}

function MainTabs({ pathname }: { pathname: string }) {
  const index = activeNavIndex(pathname);

  return (
    <ul className="relative flex">
      {/*
        One pill sliding between fixed slots reads as motion; tabs
        independently swapping their own background reads as unrelated
        colour changes that happen to line up. Every <li> below is flex-1,
        so the slots are exactly equal width — that equality is what makes a
        plain percentage transform correct with no DOM measurement:
        translateX(100%) moves the pill by exactly its own width, which is
        exactly one slot, for any viewport. DesktopNav cannot use this trick
        — its tabs are sized to their text, not equal — and measures pixel
        offsets instead.
      */}
      {index >= 0 && (
        <span
          aria-hidden
          data-nav-pill
          className="absolute inset-y-0 left-0 w-1/4 rounded-full bg-ink transition-[transform,background-color] duration-200 ease-out motion-reduce:transition-none"
          style={{ transform: `translateX(${index * 100}%)` }}
        />
      )}

      {NAV_TABS.map((tab) => (
        <li key={tab.to} className="relative z-10 min-w-0 flex-1">
          <NavLink
            to={tab.to}
            end={tab.to === '/'}
            className={({ isActive }) =>
              `flex h-12 items-center justify-center rounded-full text-[15px] font-semibold transition-colors ${
                isActive ? 'text-night' : 'text-ink'
              }`
            }
          >
            {tab.label}
          </NavLink>
        </li>
      ))}
    </ul>
  );
}

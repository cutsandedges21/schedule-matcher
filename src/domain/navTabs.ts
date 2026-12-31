// src/domain/navTabs.ts

/** A subset of components/Icon's names, kept here so domain/ imports nothing from components/. */
export type NavIcon = 'friends' | 'bell' | 'settings';

export interface NavTab {
  to: string;
  label: string;
}

export interface UtilityLink extends NavTab {
  icon: NavIcon;
}

/**
 * The floating bar on a phone, and the first tabs of the desktop header. Four
 * words and no icons: at 320px that is what fits at a readable size, and a
 * word is never a guess. They are what now, my classes, who is free, my groups.
 *
 * Calendar and Tasks are one tap into Home instead, because both are lists of
 * things Home already shows the top of.
 * Never list a tab whose route is not built: it would 404.
 */
export const NAV_TABS: readonly NavTab[] = [
  { to: '/', label: 'Home' },
  { to: '/schedule', label: 'Schedule' },
  { to: '/compare', label: 'Compare' },
  { to: '/spaces', label: 'Spaces' },
];

/**
 * The other word on the Schedule tab, for a student whose tests and due dates
 * come from Omnivox. A swipe up or down on the tab goes there and back
 * (components/NavReel). Nobody else has this page.
 */
export const DUE_DATES_TAB: NavTab = { to: '/coursework', label: 'Due dates' };

/** The desktop header has the room for the rest. */
export const DESKTOP_NAV_TABS: readonly NavTab[] = [
  ...NAV_TABS,
  { to: '/calendar', label: 'Calendar' },
  { to: '/tasks', label: 'Tasks' },
  { to: '/friends', label: 'Friends' },
];

/** Icon buttons in the phone top bar (all three) and the desktop header (the last two). */
export const UTILITY_LINKS: readonly UtilityLink[] = [
  { to: '/friends', label: 'Friends', icon: 'friends' },
  { to: '/notifications', label: 'Notifications', icon: 'bell' },
  { to: '/settings', label: 'Settings', icon: 'settings' },
];

/**
 * Mirrors NavLink's own `end`-aware active matching — exact for "/", prefix
 * for everything else — so the sliding pill (positioned from this) and each
 * tab's own text colour (driven by NavLink) can never disagree about which
 * tab is current.
 *
 * Safe to hand-roll rather than pull in react-router's matcher: every `to`
 * above is a fixed string literal, never a dynamic segment, so a prefix
 * check is exactly equivalent — as long as it checks for a trailing slash
 * rather than a bare `startsWith`, which would wrongly match "/settingsx"
 * against "/settings".
 *
 * -1 for a route that is not one of the tabs (friends, a friend's schedule,
 * upload) — those pages have no tab to highlight.
 */
export function activeNavIndex(pathname: string, tabs: readonly NavTab[] = NAV_TABS): number {
  return tabs.findIndex((tab) =>
    tab.to === '/' ? pathname === '/' : pathname === tab.to || pathname.startsWith(`${tab.to}/`)
  );
}

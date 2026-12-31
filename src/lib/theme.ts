// src/lib/theme.ts
//
// How the app looks on this phone: the theme, the background that goes with the
// colour theme, and which page's colour that one is wearing. All three are
// attributes on <html>, and src/features/theme/themes.css does the rest.
//
// index.html does the same as startTheme before the first paint, so nobody
// watches the app change colour as it opens. Change one, change the other;
// theme.test.ts runs both.

import { useSyncExternalStore } from 'react';

export type Theme = 'dark' | 'light' | 'colour';
export type Backdrop = 'deep' | 'black' | 'full' | 'pale';
export type ColourPage =
  | 'home'
  | 'schedule'
  | 'compare'
  | 'spaces'
  | 'friends'
  | 'calendar'
  | 'tasks'
  | 'notifications'
  | 'settings';

export const THEMES: readonly { id: Theme; name: string }[] = [
  { id: 'dark', name: 'Dark' },
  { id: 'light', name: 'Light' },
  { id: 'colour', name: 'Colour' },
];

/** What is behind everything in the colour theme. The others have one each. */
export const BACKDROPS: readonly { id: Backdrop; name: string }[] = [
  { id: 'deep', name: 'Deep' },
  { id: 'black', name: 'Black' },
  { id: 'full', name: 'Full' },
  { id: 'pale', name: 'Pale' },
];

/** By the first part of the address. A page that is not a tab wears the colour of the one it belongs to. */
const PAGES = new Map<string, ColourPage>(Object.entries({
  schedule: 'schedule',
  upload: 'schedule',
  compare: 'compare',
  plan: 'compare',
  plans: 'calendar',
  spaces: 'spaces',
  join: 'spaces',
  friends: 'friends',
  u: 'friends',
  invite: 'friends',
  calendar: 'calendar',
  tasks: 'tasks',
  notifications: 'notifications',
  settings: 'settings',
  icon: 'settings',
  privacy: 'settings',
  terms: 'settings',
}));

export const colourPage = (pathname: string): ColourPage => PAGES.get(pathname.split('/')[1] ?? '') ?? 'home';

interface Look {
  theme: Theme;
  backdrop: Backdrop;
}

const THEME_KEY = 'sm:theme';
const BACKDROP_KEY = 'sm:backdrop';

let current: Look = { theme: 'dark', backdrop: 'deep' };
const listeners = new Set<() => void>();

function saved<T extends string>(key: string, options: readonly { id: T }[], fallback: T): T {
  try {
    const value = localStorage.getItem(key);
    return options.find((option) => option.id === value)?.id ?? fallback;
  } catch {
    return fallback;
  }
}

function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* it lasts until the app is closed */
  }
}

/** The browser's own bars take the colour of the page. */
function showInBars(root: HTMLElement) {
  // Asked of an element of its own, because on <html> the colour may still be on
  // its way from the last page's.
  const probe = document.createElement('i');
  Object.assign(probe.dataset, root.dataset);
  root.append(probe);
  const ground = getComputedStyle(probe).getPropertyValue('--ground').trim();
  probe.remove();
  if (ground) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', `rgb(${ground})`);
}

function show(look: Look) {
  const root = document.documentElement;
  root.dataset.theme = look.theme;
  if (look.theme === 'colour') root.dataset.backdrop = look.backdrop;
  else delete root.dataset.backdrop;
  showInBars(root);

  current = look;
  for (const listener of listeners) listener();
}

export function setTheme(theme: Theme) {
  remember(THEME_KEY, theme);
  show({ ...current, theme });
}

export function setBackdrop(backdrop: Backdrop) {
  remember(BACKDROP_KEY, backdrop);
  show({ ...current, backdrop });
}

/** Each page has its own colour in the colour theme. App says when it changes. */
export function showColourPage(pathname: string) {
  const root = document.documentElement;
  const page = colourPage(pathname);
  if (root.dataset.page === page) return;
  root.dataset.page = page;
  if (current.theme === 'colour') showInBars(root);
}

/** Runs once, before React. */
export function startTheme() {
  document.documentElement.dataset.page = colourPage(window.location.pathname);
  show({
    theme: saved(THEME_KEY, THEMES, 'dark'),
    backdrop: saved(BACKDROP_KEY, BACKDROPS, 'deep'),
  });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getLook = (): Look => current;

export function useTheme(): Look {
  return useSyncExternalStore(subscribe, getLook, getLook);
}

// src/lib/appIcon.ts
//
// Which of the three logos this phone shows. Kept on the device rather than in
// the profile, because it is about a phone's home screen and not about you.
//
// What it can change: the logo in the app, the browser tab, and the icon a
// phone picks up the next time the app is added to a home screen. What nothing
// can change is an icon already sitting there. iPhones copy it once when the
// app is added and never look again (webkit.org/b/216197), so Settings sends
// people to /icon/:id to add the app again instead of pretending it worked.

import { useSyncExternalStore } from 'react';
import { DEFAULT_APP_ICON, appIconById, appIconInPath, type AppIcon, type AppIconId } from '@/domain/appIcons';
import { isStandalone } from './installPrompt';

const KEY = 'sm:icon';

let current: AppIcon = DEFAULT_APP_ICON;
/** The one this page opened with. An iPhone may have read the links by then, and not look again. */
let opened: AppIcon = DEFAULT_APP_ICON;
const listeners = new Set<() => void>();

function saved(): AppIcon | null {
  try {
    return appIconById(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

function remember(icon: AppIcon) {
  try {
    localStorage.setItem(KEY, icon.id);
  } catch {
    /* it lasts until the app is closed */
  }
}

/** Points the tab icon, both home-screen links and the logo at one drawing. */
function show(icon: AppIcon) {
  const links = { icon: icon.svg, 'apple-touch-icon': icon.touch, manifest: icon.manifest };
  for (const [rel, href] of Object.entries(links)) {
    document.querySelector(`link[rel="${rel}"]`)?.setAttribute('href', href);
  }
  if (icon === current) return;
  current = icon;
  for (const listener of listeners) listener();
}

export function setAppIcon(id: AppIconId) {
  const icon = appIconById(id) ?? DEFAULT_APP_ICON;
  remember(icon);
  show(icon);
}

/**
 * Runs once, before the first paint, so the logo never changes under anyone and
 * the links are right before the browser reads them.
 */
export function startAppIcon() {
  const { pathname, search } = window.location;
  const page = appIconInPath(pathname);
  // A home-screen copy opens at `/?icon=peek`, or plain `/` for the default. A
  // new copy has empty storage, so this is how it knows which picture was
  // tapped. A choice made in Settings since then wins.
  const launched = pathname === '/' ? appIconById(new URLSearchParams(search).get('icon')) : null;
  const picked = page ?? saved() ?? launched;

  if (picked) remember(picked);
  opened = picked ?? DEFAULT_APP_ICON;
  show(opened);

  // A phone that ignores the manifest's start page would open the installed app
  // on the page that explains how to install it.
  if (launched || (page && isStandalone())) window.history.replaceState(null, '', '/');
}

/** Whether the page has to load again for a phone to add the icon now picked. */
export const iconNeedsReload = (): boolean => current !== opened;

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getAppIcon = (): AppIcon => current;

export function useAppIcon(): AppIcon {
  return useSyncExternalStore(subscribe, getAppIcon, getAppIcon);
}

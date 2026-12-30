// @vitest-environment jsdom
// src/lib/__tests__/appIcon.test.tsx
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const LINKS = `
  <link rel="manifest" href="/manifest.webmanifest">
  <link rel="icon" type="image/svg+xml" href="/icon.svg">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">`;

const href = (rel: string) => document.querySelector(`link[rel="${rel}"]`)?.getAttribute('href');
const links = () => [href('icon'), href('apple-touch-icon'), href('manifest')];

const DEFAULTS = ['/icon.svg', '/apple-touch-icon.png', '/manifest.webmanifest'];
const PEEK = ['/icons/peek.svg', '/icons/peek-180.png', '/icons/peek.webmanifest'];
const U_FREE = ['/icons/u-free.svg', '/icons/u-free-180.png', '/icons/u-free.webmanifest'];

/** The choice lives in the module, so every test opens a new copy of the app. */
async function openApp(path: string, { installed = false } = {}) {
  window.history.replaceState(null, '', path);
  vi.stubGlobal('matchMedia', () => ({ matches: installed }));
  vi.resetModules();
  const app = await import('../appIcon');
  app.startAppIcon();
  return app;
}

beforeEach(() => {
  localStorage.clear();
  document.head.innerHTML = LINKS;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('app icon', () => {
  it('starts on the default and stores nothing, so a new default reaches everyone who never chose', async () => {
    await openApp('/');
    expect(links()).toEqual(DEFAULTS);
    expect(localStorage).toHaveLength(0);
  });

  it('moves the tab icon and both home-screen links, and is still there next time', async () => {
    const app = await openApp('/settings');
    app.setAppIcon('peek');
    expect(links()).toEqual(PEEK);

    document.head.innerHTML = LINKS;
    await openApp('/schedule');
    expect(links()).toEqual(PEEK);
  });

  it('changes the logo on screen at once', async () => {
    const app = await openApp('/');
    const Name = () => <p>{app.useAppIcon().name}</p>;
    render(<Name />);
    expect(screen.getByText('One free slot')).toBeDefined();
    act(() => app.setAppIcon('u-free'));
    expect(screen.getByText('u free?')).toBeDefined();
  });

  it('has the right links from the start on the page an iPhone adds the app from', async () => {
    localStorage.setItem('sm:icon', 'peek');
    await openApp('/icon/u-free');
    expect(links()).toEqual(U_FREE);
    expect(window.location.pathname).toBe('/icon/u-free');
  });

  it('knows its icon in a new home-screen copy, which starts with empty storage', async () => {
    await openApp('/?icon=peek', { installed: true });
    expect(links()).toEqual(PEEK);
    expect(window.location.href).not.toContain('icon=');

    // A notification opens some other page, with no hint in the address.
    document.head.innerHTML = LINKS;
    await openApp('/spaces/abc', { installed: true });
    expect(links()).toEqual(PEEK);
  });

  it('lets a later choice in Settings beat the icon the copy was added with', async () => {
    const app = await openApp('/?icon=peek', { installed: true });
    app.setAppIcon('slot');
    await openApp('/?icon=peek', { installed: true });
    expect(links()).toEqual(DEFAULTS);
  });

  it('opens Home when a phone launches the installed app on the install page', async () => {
    await openApp('/icon/peek', { installed: true });
    expect(window.location.pathname).toBe('/');
    expect(links()).toEqual(PEEK);
  });

  it('ignores an icon that does not exist', async () => {
    localStorage.setItem('sm:icon', 'gone');
    await openApp('/?icon=nope');
    expect(links()).toEqual(DEFAULTS);
  });

  it('still changes for this visit when the browser blocks storage', async () => {
    const blocked = () => {
      throw new DOMException('denied', 'SecurityError');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    const app = await openApp('/');
    app.setAppIcon('peek');
    expect(links()).toEqual(PEEK);
  });
});

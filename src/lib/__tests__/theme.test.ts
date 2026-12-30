// @vitest-environment jsdom
// src/lib/__tests__/theme.test.ts
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BACKDROPS, colourPage, setBackdrop, setTheme, showColourPage, startTheme, THEMES } from '../theme';

const root = document.documentElement;
const look = () => ({ ...root.dataset });

/** The copy in index.html that runs before the first paint. */
const early = new Function(
  readFileSync('index.html', 'utf8').match(/<script data-theme-start>([\s\S]*?)<\/script>/)![1],
);

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  document.head.innerHTML = '<meta name="theme-color"><meta name="color-scheme" content="dark">';
  startTheme();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('the chosen theme', () => {
  it('is dark until somebody picks another', () => {
    expect(look()).toEqual({ theme: 'dark', page: 'home' });
    expect(localStorage).toHaveLength(0);
  });

  it('shows straight away and is there next time', () => {
    setTheme('light');
    expect(look()).toEqual({ theme: 'light', page: 'home' });

    delete root.dataset.theme;
    startTheme();
    expect(look()).toEqual({ theme: 'light', page: 'home' });
  });

  it('keeps the background for the colour theme only', () => {
    setTheme('colour');
    expect(look().backdrop).toBe('deep');
    setBackdrop('pale');
    expect(look().backdrop).toBe('pale');
    setTheme('dark');
    expect(look().backdrop).toBeUndefined();
    setTheme('colour');
    expect(look().backdrop).toBe('pale');
  });

  it('ignores a value it does not know', () => {
    localStorage.setItem('sm:theme', 'sepia');
    localStorage.setItem('sm:backdrop', 'stripes');
    startTheme();
    expect(look()).toEqual({ theme: 'dark', page: 'home' });
  });

  it('still changes when the browser refuses to store anything', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    startTheme();
    expect(look().theme).toBe('dark');
    setTheme('colour');
    expect(look().theme).toBe('colour');
  });
});

describe('the colour of a page', () => {
  it.each([
    ['/', 'home'],
    ['/schedule', 'schedule'],
    ['/schedule/availability', 'schedule'],
    ['/upload', 'schedule'],
    ['/compare/alex', 'compare'],
    ['/spaces/1/polls/2', 'spaces'],
    ['/u/alex', 'friends'],
    ['/settings/customization', 'settings'],
    ['/icon/peek', 'settings'],
    ['/nothing-here', 'home'],
    ['/constructor', 'home'],
  ])('%s is %s', (path, page) => {
    expect(colourPage(path)).toBe(page);
    showColourPage(path);
    expect(look().page).toBe(page);
  });
});

describe('index.html', () => {
  const PATHS = [
    '/', '/schedule', '/upload', '/compare', '/plan', '/spaces/1', '/join/x', '/friends', '/u/a', '/invite/a',
    '/calendar', '/tasks', '/notifications', '/settings/school', '/icon/peek', '/privacy', '/terms', '/nope', '/constructor',
  ];
  const SAVED = [null, 'sepia', ...THEMES.map((t) => t.id)];
  const BEHIND = [null, 'stripes', ...BACKDROPS.map((b) => b.id)];

  it('sets the same look before the first paint as the app does after it', () => {
    for (const path of PATHS) {
      for (const theme of SAVED) {
        for (const backdrop of BEHIND) {
          localStorage.clear();
          if (theme) localStorage.setItem('sm:theme', theme);
          if (backdrop) localStorage.setItem('sm:backdrop', backdrop);
          window.history.replaceState(null, '', path);

          for (const key of Object.keys(root.dataset)) delete root.dataset[key];
          early();
          const before = look();
          startTheme();
          expect(before, `${path} ${theme} ${backdrop}`).toEqual(look());
        }
      }
    }
  });
});

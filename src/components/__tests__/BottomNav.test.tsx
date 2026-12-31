// @vitest-environment jsdom
// src/components/__tests__/BottomNav.test.tsx
import { describe, it, expect, afterEach, vi } from 'vitest';
import { act, render, screen, cleanup, fireEvent } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';

vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ profile: { username: 'riley' } }) }));
/** Null for nearly everyone: no Omnivox, so no due dates and no sign of them. */
const coursework = { data: null as object | null, reload: vi.fn(async () => {}) };
vi.mock('@/features/coursework/api', () => ({ useCoursework: () => coursework }));

const { default: BottomNav } = await import('../BottomNav');

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  coursework.data = null;
  coursework.reload.mockClear();
});

function pillTransform(): string | null {
  return document.querySelector<HTMLElement>('[data-nav-pill]')?.style.transform ?? null;
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <BottomNav />
    </MemoryRouter>
  );
}

const labels = () => screen.getAllByRole('listitem').map((item) => item.textContent);

const MAIN = ['Home', 'Schedule', 'Compare', 'Spaces'];
const ON_SETTINGS = ['Home', 'My code', 'Instagram', 'Buy me a coffee'];

describe('BottomNav', () => {
  it('parks the pill at the first slot for the root route', () => {
    renderAt('/');
    expect(pillTransform()).toBe('translateX(0%)');
  });

  it('slides the pill one slot per tab', () => {
    const cases: Array<[string, string]> = [
      ['/schedule', 'translateX(100%)'],
      ['/compare', 'translateX(200%)'],
      ['/spaces', 'translateX(300%)'],
    ];
    for (const [path, transform] of cases) {
      const { unmount } = renderAt(path);
      expect(pillTransform()).toBe(transform);
      unmount();
    }
  });

  it('follows a subpath of a tab, same as the tab itself', () => {
    renderAt('/spaces/abc/members');
    expect(pillTransform()).toBe('translateX(300%)');
  });

  it('renders no pill at all on a route that is not a tab', () => {
    renderAt('/upload');
    expect(pillTransform()).toBeNull();
  });

  it('renders no pill for what lives in the top bar or on Home on a phone', () => {
    for (const path of ['/friends', '/notifications', '/calendar', '/tasks']) {
      const { unmount } = renderAt(path);
      expect(pillTransform()).toBeNull();
      unmount();
    }
  });

  // The pill is a quarter of the bar wide, so a fifth tab would leave it adrift.
  it('has exactly as many tabs as the pill has slots', () => {
    renderAt('/');
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
  });

  it('holds the main tabs everywhere but Settings, a space’s own settings included', () => {
    for (const path of ['/', '/notifications', '/schedule/availability', '/spaces/abc/settings']) {
      const { unmount } = renderAt(path);
      expect(labels(), path).toEqual(MAIN);
      unmount();
    }
  });
});

describe('BottomNav on the Settings pages', () => {
  it('holds Home, My code, Instagram and the coffee, in that order', () => {
    for (const path of ['/settings', '/settings/notifications', '/settings/customization']) {
      const { unmount } = renderAt(path);
      expect(labels(), path).toEqual(ON_SETTINGS);
      unmount();
    }
  });

  it('marks none of them as the current page', () => {
    renderAt('/settings');
    expect(pillTransform()).toBeNull();
    expect(document.querySelector('[aria-current]')).toBeNull();
  });

  it('opens the two outside links in a tab of their own', () => {
    renderAt('/settings');
    const links = {
      Instagram: 'https://www.instagram.com/schedulematcher.app/',
      'Buy me a coffee': 'https://buymeacoffee.com/schedulematcher',
    };
    for (const [name, href] of Object.entries(links)) {
      const link = screen.getByRole('link', { name });
      expect(link.getAttribute('href')).toBe(href);
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    }
  });

  // The coffee used to be on Settings in development only.
  it('has the coffee in a production build too', () => {
    vi.stubEnv('DEV', false);
    vi.stubEnv('PROD', true);
    renderAt('/settings');
    expect(screen.getByRole('link', { name: 'Buy me a coffee' })).toBeDefined();
  });

  it('gives the bar back to the main tabs when Home is tapped', () => {
    renderAt('/settings');
    fireEvent.click(screen.getByRole('link', { name: 'Home' }));
    expect(labels()).toEqual(MAIN);
    expect(pillTransform()).toBe('translateX(0%)');
  });
});

describe('BottomNav for a student with due dates from Omnivox', () => {
  let path = '';
  let go: (to: string) => void;
  function Watch() {
    path = useLocation().pathname;
    go = useNavigate();
    return null;
  }
  function open(at: string) {
    coursework.data = {};
    return render(
      <MemoryRouter initialEntries={[at]}>
        <BottomNav />
        <Watch />
      </MemoryRouter>
    );
  }
  const reel = () => document.querySelector<HTMLElement>('.nav-reel')!;
  /** The word in the middle of the window, at its full height. */
  function word() {
    const whole = [...document.querySelectorAll<HTMLElement>('.nav-reel-drum > span')].filter((face) =>
      /translateY\(-?0\.000px\) scaleY\(1\.0000\)/.test(face.style.transform)
    );
    expect(whole).toHaveLength(1);
    return whole[0].textContent;
  }
  function swipe(dy: number, dx = 0) {
    const at = (x: number, y: number) => ({ pointerId: 1, isPrimary: true, button: 0, clientX: x, clientY: y });
    fireEvent.pointerDown(reel(), at(100, 100));
    fireEvent.pointerMove(reel(), at(100 + dx / 2, 100 + dy / 2));
    fireEvent.pointerMove(reel(), at(100 + dx, 100 + dy));
    fireEvent.pointerUp(reel(), at(100 + dx, 100 + dy));
  }

  it('is not there for anyone else', () => {
    renderAt('/schedule');
    expect(document.querySelector('.nav-reel')).toBeNull();
    expect(screen.getByRole('link', { name: 'Schedule' }).textContent).toBe('Schedule');
  });

  it('opens the due dates on a swipe up or down, and Schedule on the next', () => {
    for (const dy of [-30, 30]) {
      const { unmount } = open('/schedule');
      expect(word()).toBe('Schedule');
      swipe(dy);
      expect(path).toBe('/coursework');
      expect(word()).toBe('Due dates');
      swipe(dy);
      expect(path).toBe('/schedule');
      expect(word()).toBe('Schedule');
      unmount();
    }
  });

  it('works from any page, and keeps the pill on its slot', () => {
    open('/');
    swipe(-30);
    expect(path).toBe('/coursework');
    expect(pillTransform()).toBe('translateX(100%)');
    expect(reel().getAttribute('aria-current')).toBe('page');
  });

  it('does not take the tap that ends a swipe for a tap', () => {
    open('/schedule');
    swipe(-30);
    fireEvent.click(reel());
    expect(path).toBe('/coursework');
  });

  it('is an ordinary tab for a tap, also a shaky one', () => {
    open('/');
    swipe(3, 4);
    expect(path).toBe('/');
    fireEvent.click(reel());
    expect(path).toBe('/schedule');
    expect(word()).toBe('Schedule');
  });

  it('goes back to Schedule on a tap at the due dates', () => {
    open('/coursework');
    expect(word()).toBe('Due dates');
    fireEvent.click(reel());
    expect(path).toBe('/schedule');
    expect(word()).toBe('Schedule');
  });

  it('springs back from a swipe sideways, or one the phone took over', () => {
    open('/schedule');
    swipe(-20, 60);
    expect(path).toBe('/schedule');
    expect(word()).toBe('Schedule');
    const at = (y: number) => ({ pointerId: 1, isPrimary: true, button: 0, clientX: 0, clientY: y });
    fireEvent.pointerDown(reel(), at(100));
    fireEvent.pointerMove(reel(), at(60));
    fireEvent.pointerCancel(reel(), at(60));
    expect(path).toBe('/schedule');
    expect(word()).toBe('Schedule');
  });

  it('turns with the arrow keys', () => {
    open('/schedule');
    fireEvent.keyDown(reel(), { key: 'ArrowUp' });
    expect(path).toBe('/coursework');
    fireEvent.keyDown(reel(), { key: 'ArrowDown' });
    expect(path).toBe('/schedule');
  });

  it('shows the word of the page, however the student got there', () => {
    open('/');
    act(() => go('/coursework'));
    expect(word()).toBe('Due dates');
    expect(screen.getByRole('link', { name: 'Due dates, back to Schedule' })).toBe(reel());
    act(() => go('/compare'));
    expect(word()).toBe('Schedule');
    expect(screen.getByRole('link', { name: 'Schedule' })).toBe(reel());
  });

  // Removing your Omnivox data forgets the answer and opens Home, with this same bar.
  it('asks again on the next page once the answer is forgotten', () => {
    open('/coursework');
    expect(coursework.reload).not.toHaveBeenCalled();
    act(() => go('/'));
    expect(coursework.reload).toHaveBeenCalledTimes(1);
  });
});

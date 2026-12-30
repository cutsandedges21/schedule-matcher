// @vitest-environment jsdom
// src/components/__tests__/BottomNav.test.tsx
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ profile: { username: 'riley' } }) }));

const { default: BottomNav } = await import('../BottomNav');

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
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

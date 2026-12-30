// @vitest-environment jsdom
// src/components/__tests__/BottomNav.test.tsx
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import BottomNav from '../BottomNav';

afterEach(cleanup);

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
    for (const path of ['/friends', '/settings', '/calendar', '/tasks']) {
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

  it('renders every tab label', () => {
    renderAt('/');
    for (const label of ['Home', 'Schedule', 'Compare', 'Spaces']) {
      expect(screen.getByText(label)).toBeDefined();
    }
  });
});

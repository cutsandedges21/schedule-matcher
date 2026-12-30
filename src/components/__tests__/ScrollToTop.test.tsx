// @vitest-environment jsdom
// src/components/__tests__/ScrollToTop.test.tsx
import { act, cleanup, render } from '@testing-library/react';
import { MemoryRouter, useNavigate, type NavigateFunction } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ScrollToTop from '../ScrollToTop';

let go: NavigateFunction;
const scrollTo = vi.fn();

function Grab() {
  go = useNavigate();
  return null;
}

beforeEach(() => {
  scrollTo.mockClear();
  vi.stubGlobal('scrollTo', scrollTo);
  render(
    <MemoryRouter initialEntries={['/settings']}>
      <ScrollToTop />
      <Grab />
    </MemoryRouter>,
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('ScrollToTop', () => {
  it('starts a new page at the top', () => {
    expect(scrollTo).not.toHaveBeenCalled();
    act(() => void go('/privacy'));
    expect(scrollTo.mock.calls).toEqual([[0, 0]]);
  });

  it('stays put when only the filter in the address changes', () => {
    act(() => void go('/settings?with=sam'));
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('leaves going back to the browser', () => {
    act(() => void go('/privacy'));
    scrollTo.mockClear();
    act(() => void go(-1));
    expect(scrollTo).not.toHaveBeenCalled();
  });
});

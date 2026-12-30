// @vitest-environment jsdom
// src/lib/__tests__/useNow.test.tsx
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useNow } from '../useNow';

function Clock() {
  return <p>{new Date(useNow()).toISOString().slice(11, 19)}</p>;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2027-02-02T14:29:40Z'));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('useNow', () => {
  it('moves on when the minute turns, then every minute', () => {
    render(<Clock />);
    expect(screen.getByText('14:29:40')).toBeDefined();
    act(() => void vi.advanceTimersByTime(20_000));
    expect(screen.getByText('14:30:00')).toBeDefined();
    act(() => void vi.advanceTimersByTime(60_000));
    expect(screen.getByText('14:31:00')).toBeDefined();
  });

  // A phone freezes timers in the background, so the app wakes up hours later
  // with the old time on screen.
  it('catches up the moment the app is opened again', () => {
    render(<Clock />);
    vi.setSystemTime(new Date('2027-02-02T17:05:10Z'));
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(screen.getByText('17:05:10')).toBeDefined();
  });

  it('stops when the screen goes away', () => {
    const { unmount } = render(<Clock />);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});

// src/lib/__tests__/pretend.test.ts
import { afterEach, expect, it, vi } from 'vitest';
import { nowMs, pretend, pretending } from '../pretend';

const forget = vi.hoisted(() => vi.fn());
vi.mock('../remembered', () => ({ forget }));

afterEach(() => pretend(null));

it('holds the clock at the example, and lets it go again', () => {
  pretend({ now: 1234, answer: () => null });
  expect(nowMs()).toBe(1234);
  pretend(null);
  expect(pretending()).toBeNull();
  expect(Math.abs(nowMs() - Date.now())).toBeLessThan(1000);
});

it('forgets what was remembered both ways', () => {
  forget.mockClear();
  pretend({ now: 1234, answer: () => null });
  pretend(null);
  expect(forget.mock.calls).toEqual([['everything'], ['everything']]);
});

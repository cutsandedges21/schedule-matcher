// @vitest-environment jsdom
// src/features/auth/__tests__/redirect.test.ts
import { afterEach, describe, expect, it, vi } from 'vitest';
import { consumeRedirect, peekRedirect, rememberRedirect } from '../redirect';

afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
});

describe('pending redirect', () => {
  it('hands the page back once, then falls back to Home', () => {
    rememberRedirect('/invite/alice');
    expect(peekRedirect()).toBe('/invite/alice');
    expect(consumeRedirect()).toBe('/invite/alice');
    expect(consumeRedirect()).toBe('/');
  });

  it('never remembers the pages that would loop', () => {
    for (const path of ['/', '/login', '/onboarding']) rememberRedirect(path);
    expect(peekRedirect()).toBe('/');
  });

  // Chrome with "block all cookies" throws on any access, and RequireAuth
  // calls these on every screen, so a throw here is a blank app.
  it('sends you Home instead of crashing when the browser blocks storage', () => {
    const blocked = () => {
      throw new DOMException('denied', 'SecurityError');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(blocked);
    expect(() => rememberRedirect('/invite/alice')).not.toThrow();
    expect(consumeRedirect()).toBe('/');
  });
});

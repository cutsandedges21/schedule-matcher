// @vitest-environment jsdom
// src/components/__tests__/InstallInstructions.test.tsx
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import InstallInstructions from '../InstallInstructions';

const safari = (version: string) =>
  `Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${version} Mobile/15E148 Safari/604.1`;
const CHROME_ON_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0.0.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36';

function steps(userAgent: string, replacing = false) {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
  render(<InstallInstructions replacing={replacing} />);
  return screen.getAllByRole('listitem').map((item) => item.textContent ?? '');
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('InstallInstructions', () => {
  it('sends Safari 27 to the menu on the left of the address', () => {
    const [share, add] = steps(safari('27.1'));
    expect(share).toContain('on the left of the address, then Share');
    expect(add).toContain('“View More”, then “Add to Home Screen”');
  });

  it('sends Safari 26 to the dots on the right', () => {
    const [share, add] = steps(safari('26.2'));
    expect(share).toContain('on the right of the address, then Share');
    expect(add).toContain('“View More”');
  });

  it('keeps the plain Share button for older iPhones', () => {
    const [share, add] = steps(safari('18.6'));
    expect(share).toContain('at the bottom of the screen');
    expect(add).toBe('2Scroll down and tap “Add to Home Screen”.');
  });

  it('does not guess where another iPhone browser keeps Share', () => {
    const [share] = steps(CHROME_ON_IPHONE);
    expect(share).toMatch(/^1Tap Share\s*\./);
  });

  it('says nothing about an old copy the first time', () => {
    expect(steps(safari('27.0')).join()).not.toContain('old one');
    cleanup();
    expect(steps(ANDROID).join()).not.toContain('old one');
  });

  it('puts the old copy last on iPhone and first on Android, where Chrome refuses a second', () => {
    const iphone = steps(safari('27.0'), true);
    expect(iphone.at(-1)).toContain('Delete the old one.');
    expect(iphone.at(-1)).toContain('sign in once more');

    fireEvent.click(screen.getByRole('tab', { name: 'Android' }));
    expect(screen.getAllByRole('listitem')[0]?.textContent).toContain('Delete the old one.');
  });
});

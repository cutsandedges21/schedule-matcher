// @vitest-environment jsdom
// src/components/__tests__/InstallInstructions.test.tsx
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { safariBarTravel } from '@/lib/safariBar';
import InstallInstructions from '../InstallInstructions';

vi.mock('@/lib/safariBar', () => ({ safariBarTravel: vi.fn() }));
const COMPACT = 40;
const BOTTOM = 100;
const TOP = 152;

const safari = (version: string) =>
  `Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${version} Mobile/15E148 Safari/604.1`;
const CHROME_ON_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0.0.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36';

function steps(userAgent: string, replacing = false, barTravel = COMPACT) {
  vi.mocked(safariBarTravel).mockReturnValue(barTravel);
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
  render(<InstallInstructions replacing={replacing} />);
  return screen.getAllByRole('listitem').map((item) => item.textContent ?? '');
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('InstallInstructions', () => {
  it.each(['26.2', '27.1'])('has Safari %s hold the address, with the menu beside it as the other way', (version) => {
    const [share, add] = steps(safari(version));
    expect(share).toContain('Hold the address at the bottom of the screen, then tap Share');
    expect(share).toMatch(/Or tap\s+beside the address, then Share/);
    expect(add).toContain('“View More”, then “Add to Home Screen”');
  });

  it.each([BOTTOM, TOP])('just says Share when Safari’s layout always shows it (%ipx)', (travel) => {
    const [share, add] = steps(safari('27.1'), false, travel);
    expect(share).toMatch(/^1Tap Share\s*\.Can’t see it\?/);
    expect(add).toContain('“View More”');
  });

  it('treats a browser that can’t say as the layout iPhones come with', () => {
    expect(steps(safari('27.1'), false, 0)[0]).toContain('Hold the address');
  });

  it('keeps the plain Share button for older iPhones', () => {
    const [share, add] = steps(safari('18.6'), false, BOTTOM);
    expect(share).toMatch(/^1Tap Share\s+at the bottom of the screen/);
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

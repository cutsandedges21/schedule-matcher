// @vitest-environment jsdom
// src/features/friends/__tests__/ProfileCard.test.tsx
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Profile } from '@/domain/types';
import ProfileCard from '../ProfileCard';

const noah: Profile = {
  id: 'p1',
  username: 'noah_v',
  displayName: 'Noah Verdier',
  avatarUrl: null,
  inviteCode: 'x',
  school: 'vanier',
  banner: null,
  shinyUsername: true,
  pinned: false,
};

const card = (profile: Partial<Profile>) => {
  cleanup();
  return render(<ProfileCard profile={{ ...noah, ...profile }} />).container.firstElementChild as HTMLElement;
};

afterEach(cleanup);

describe('ProfileCard', () => {
  it('paints the card with the banner and fixes its text colours', () => {
    const el = card({ banner: 'hue-210' });
    expect(el.style.getPropertyValue('--banner')).toContain('linear-gradient');
    expect(el.style.color).toBe('rgb(255, 255, 255)');
    expect(screen.getByText('@noah_v').style.getPropertyValue('--shine-from')).toBe('#FFD56B');
    expect(screen.getByText('Noah Verdier').className).not.toContain('text-muted');
  });

  it.each([null, 'a-banner-we-dropped'])('is a plain card in the app’s own colours for %p', (banner) => {
    const el = card({ banner });
    expect(el.className).toContain('bg-surface');
    expect(el.getAttribute('style')).toBeNull();
    expect(screen.getByText('Noah Verdier').className).toContain('text-muted');
  });

  // Banners used to be a strip on top, which made the card taller.
  it('puts nothing extra on the card for a banner', () => {
    const count = (el: HTMLElement) => el.querySelectorAll('*').length;
    expect(count(card({ banner: 'dusk' }))).toBe(count(card({ banner: null })));
  });
});

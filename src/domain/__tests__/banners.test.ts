import { describe, expect, it } from 'vitest';
import {
  BANNERS,
  BANNER_GOLD,
  BANNER_ID_PATTERN,
  BANNER_TEXT,
  bannerById,
  bannerForHue,
  bannerGradient,
  type Banner,
} from '../banners';
import { HUE_STEPS, contrastRatio, relativeLuminance } from '../hue';
import { SCHOOLS } from '../schools';

const HEX = /^#[0-9A-F]{6}$/;

/** Everything a card can be painted with: the hand-picked ones and all 360 hues. */
const ALL: readonly Banner[] = [...BANNERS, ...Array.from({ length: 360 }, (_, hue) => bannerForHue(hue))];

/** The colours a gradient passes through, a tenth of the way at a time, mixed as CSS mixes them. */
function colours({ stops }: Banner): string[] {
  const rgb = stops.map((stop) => [1, 3, 5].map((i) => parseInt(stop.slice(i, i + 2), 16)));
  return rgb.slice(1).flatMap((to, i) =>
    Array.from({ length: 11 }, (_, step) => {
      const mixed = rgb[i].map((from, c) => Math.round(from + ((to[c] - from) * step) / 10));
      return `#${mixed.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    })
  );
}

/**
 * The brightest colour each one passes through. Everything on a card is lighter
 * than its banner, so this is where all of it is hardest to read.
 */
const BRIGHTEST = ALL.map((banner) => ({
  id: banner.id,
  colour: colours(banner).reduce((a, b) => (relativeLuminance(b) > relativeLuminance(a) ? b : a)),
}));

describe('every banner', () => {
  it('has a unique id', () => {
    const ids = ALL.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  // The same pattern as the profiles_banner_format check constraint in
  // migration 0008. If these drift, the picker offers a banner the database
  // refuses to store and the tap fails with a constraint violation.
  it('has an id the database will accept', () => {
    for (const banner of ALL) expect(banner.id, banner.id).toMatch(BANNER_ID_PATTERN);
  });

  it('has well-formed stops and a name', () => {
    for (const banner of ALL) {
      expect(banner.name.length, banner.id).toBeGreaterThan(0);
      expect(banner.stops.filter((stop) => !HEX.test(stop)), banner.id).toEqual([]);
    }
  });

  /**
   * The banner drifts by sliding copies of its gradient sideways. If the first
   * and last stop differ, the join is a visible hard cut every few seconds —
   * which reads as a rendering bug rather than a style.
   */
  it('loops seamlessly', () => {
    for (const banner of ALL) {
      expect(banner.stops[0], banner.id).toBe(banner.stops[banner.stops.length - 1]);
    }
  });

  /**
   * The banner is the background of the whole card and it moves, so every
   * colour in it ends up behind every letter. The gold username is the hard
   * one: it is darker than white, and at 18px it gets no large-text discount.
   */
  it('keeps the names readable all the way through the drift', () => {
    for (const text of [BANNER_TEXT, ...Object.values(BANNER_GOLD)]) {
      const tooClose = BRIGHTEST.filter(({ colour }) => contrastRatio(text, colour) < 4.5);
      expect(tooClose, text).toEqual([]);
    }
  });

  // The chip carries its own text and background (schools.test.ts). What a
  // banner could take away is its shape, and 3:1 is the bar for that.
  it('keeps every college chip standing out', () => {
    for (const school of SCHOOLS) {
      const tooClose = BRIGHTEST.filter(({ colour }) => contrastRatio(school.accentSoft, colour) < 3);
      expect(tooClose, school.id).toEqual([]);
    }
  });
});

describe('bannerForHue', () => {
  it('gives every colour in the picker its own name', () => {
    expect(new Set(HUE_STEPS.map((hue) => bannerForHue(hue).name)).size).toBe(HUE_STEPS.length);
  });
});

describe('bannerById', () => {
  // Stored in profiles from before the picker offered hues.
  it.each(['ember', 'forest', 'nebula', 'lagoon', 'dusk', 'gold'])('still finds %s', (id) => {
    expect(bannerById(id)?.id).toBe(id);
  });

  it('finds every hue', () => {
    for (let hue = 0; hue < 360; hue += 1) expect(bannerById(`hue-${hue}`)).toEqual(bannerForHue(hue));
  });

  it.each([null, undefined, '', 'a-banner-we-dropped', 'hue-360', 'hue-007', 'hue-'])('returns null for %p', (id) => {
    expect(bannerById(id)).toBeNull();
  });
});

describe('bannerGradient', () => {
  it('builds a gradient from the stops in order', () => {
    expect(bannerGradient({ id: 'x', name: 'X', stops: ['#000000', '#111111', '#000000'] })).toBe(
      'linear-gradient(90deg, #000000, #111111, #000000)'
    );
  });
});

// src/domain/banners.ts
import { hueAtLuminance, normaliseHue, parseHueId } from './hue';

export interface Banner {
  /** Stored verbatim in profiles.banner. Must match BANNER_ID_PATTERN. */
  id: string;
  name: string;
  /**
   * Gradient stops, drawn left to right and drifting sideways. First and last
   * should match, or the loop visibly jumps when the animation wraps.
   */
  stops: readonly string[];
}

/**
 * The same pattern the `profiles_banner_format` check constraint enforces
 * (migration 0008). A test asserts every id here satisfies it, so the code and
 * the schema cannot drift into a state where saving a banner 400s.
 */
export const BANNER_ID_PATTERN = /^[a-z0-9-]{2,32}$/;

/**
 * The colour of everything written on a banner. Fixed, where the rest of the
 * app uses named colours: a banner looks the same in every theme, so the text
 * on it has to as well.
 */
export const BANNER_TEXT = '#FFFFFF';

/** The gold username on a banner: how it starts, how it ends, and the glint. */
export const BANNER_GOLD = { from: '#FFD56B', to: '#FFE9A8', peak: '#FFFFFF' } as const;

/**
 * How bright a stop may get, as relative luminance. The banner is the whole
 * card and it moves, so every stop passes behind every letter: at this level
 * the gold username clears 4.5:1 and white clears 6:1. banners.test.ts holds
 * all of them to that, the hand-picked ones included.
 */
const BRIGHTEST = 0.11;

/**
 * Hand-picked, from before students chose their own hue. The picker no longer
 * offers them, but profiles still store them.
 */
export const BANNERS: readonly Banner[] = [
  {
    id: 'ember',
    name: 'Ember',
    stops: ['#A60C26', '#AA3300', '#B30920', '#5B0A1E', '#A60C26'],
  },
  {
    id: 'forest',
    name: 'Forest',
    stops: ['#0C5123', '#2E6A06', '#0B622B', '#052E1B', '#0C5123'],
  },
  {
    id: 'nebula',
    name: 'Nebula',
    stops: ['#531790', '#A015AA', '#7521BD', '#2D115F', '#531790'],
  },
  {
    id: 'lagoon',
    name: 'Lagoon',
    stops: ['#034E7A', '#03676F', '#0459A4', '#052965', '#034E7A'],
  },
  {
    id: 'dusk',
    name: 'Dusk',
    stops: ['#2C298C', '#B50F5D', '#6E1FE6', '#1C1852', '#2C298C'],
  },
  {
    id: 'gold',
    name: 'Gold',
    stops: ['#743206', '#7D5600', '#8F4504', '#501B04', '#743206'],
  },
];

const BY_ID = new Map(BANNERS.map((banner) => [banner.id, banner]));

/** Id prefix for a student-chosen hue, e.g. `hue-210`. */
const HUE_PREFIX = 'hue-';

/**
 * What a hue is called, every 15 degrees, as it comes out on a card. Read out
 * by a screen reader, which would otherwise offer "hue 210".
 */
const HUE_NAMES = [
  'Red', 'Brick', 'Rust', 'Bronze', 'Olive', 'Moss', 'Fern', 'Leaf',
  'Green', 'Emerald', 'Jade', 'Pine', 'Teal', 'Ocean', 'Cobalt', 'Blue',
  'Indigo', 'Violet', 'Purple', 'Plum', 'Magenta', 'Raspberry', 'Rose', 'Crimson',
];

/**
 * A banner built from any hue the student picks.
 *
 * Dark, bright, mid, darkest, dark: the bright stop reads as a sheen
 * travelling across the card. One hue on its own looks flat, so two stops lean
 * to a neighbour. The bright one leans away from yellow, which goes to mud
 * this dark, and the darkest leans towards blue, as shadows do.
 */
export function bannerForHue(hue: number): Banner {
  const h = normaliseHue(hue);
  const sheen = h < 70 ? h - 24 : h + 24;
  const shadow = h < 70 || h > 240 ? h - 18 : h + 18;
  const dark = hueAtLuminance(h, 0.92, 0.07);
  return {
    id: `${HUE_PREFIX}${h}`,
    name: HUE_NAMES[Math.round(h / 15) % HUE_NAMES.length],
    stops: [
      dark,
      hueAtLuminance(sheen, 0.92, BRIGHTEST),
      hueAtLuminance(h, 0.92, 0.09),
      hueAtLuminance(shadow, 0.92, 0.025),
      dark,
    ],
  };
}

/**
 * Null for "no banner", and null too for an id we do not know. Callers render
 * the plain card for both. Never throws.
 */
export function bannerById(id: string | null | undefined): Banner | null {
  if (!id) return null;

  const preset = BY_ID.get(id);
  if (preset) return preset;

  const hue = parseHueId(id, HUE_PREFIX);
  return hue === null ? null : bannerForHue(hue);
}

/** One copy of a banner's gradient. card.css lays copies side by side and slants them. */
export function bannerGradient(banner: Banner): string {
  return `linear-gradient(90deg, ${banner.stops.join(', ')})`;
}

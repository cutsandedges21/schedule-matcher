// src/domain/__tests__/sponsors.test.ts
import { describe, expect, it } from 'vitest';
import { PICKABLE_SCHOOLS } from '../schools';
import { campusFor, CAMPUSES, MAX_SPONSORS, pickSponsors, rowToSponsor, type Sponsor } from '../sponsors';

const sponsor = (id: string, category = 'cafe', priority = false): Sponsor => ({
  id,
  name: id,
  category,
  logoUrl: '/sponsors/a.png',
  dealText: null,
  linkUrl: 'https://a.example',
  address: '1 Main Street',
  priority,
});

/** The same dice on every run (mulberry32), so "about 3x" never fails by bad luck. */
function dice(seed = 1) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LOADS = 20_000;

/** How many page loads out of LOADS each sponsor was on screen for, and in front on. */
function share(sponsors: Sponsor[]) {
  const random = dice();
  const shown: Record<string, number> = {};
  const first: Record<string, number> = {};
  for (let i = 0; i < LOADS; i += 1) {
    const cards = pickSponsors(sponsors, random);
    for (const { id } of cards) shown[id] = (shown[id] ?? 0) + 1;
    first[cards[0].id] = (first[cards[0].id] ?? 0) + 1;
  }
  return { shown, first };
}

describe('campusFor', () => {
  it('goes by your own school first, then your group’s', () => {
    expect(campusFor(['dawson', 'vanier'])).toBe('dawson');
    expect(campusFor([null, undefined, 'dawson', 'vanier'])).toBe('dawson');
  });

  it('skips a college that has no sponsors, and falls back to Vanier', () => {
    expect(campusFor(['john-abbott', 'dawson'])).toBe('dawson');
    expect(campusFor(['john-abbott'])).toBe('vanier');
    expect(campusFor([null])).toBe('vanier');
    expect(campusFor([])).toBe('vanier');
  });

  it('covers every college a student can pick', () => {
    expect(PICKABLE_SCHOOLS.map((s) => s.id)).toEqual([...CAMPUSES]);
  });
});

describe('pickSponsors', () => {
  it('shows one sponsor per category, and three at most', () => {
    const crowd = ['cafe', 'gym', 'tutoring', 'food'].flatMap((kind) => [sponsor(`${kind} 1`, kind), sponsor(`${kind} 2`, kind, true)]);
    for (let seed = 0; seed < 200; seed += 1) {
      const kinds = pickSponsors(crowd, dice(seed)).map((s) => s.category);
      expect(kinds).toHaveLength(MAX_SPONSORS);
      expect(new Set(kinds).size).toBe(MAX_SPONSORS);
    }
    expect(pickSponsors([sponsor('a'), sponsor('b')])).toHaveLength(1);
    expect(pickSponsors([])).toEqual([]);
  });

  it('shares a category evenly when nobody in it has priority', () => {
    const { shown } = share(['a', 'b', 'c', 'd'].map((id) => sponsor(id)));
    for (const id of ['a', 'b', 'c', 'd']) expect(shown[id] / LOADS).toBeCloseTo(1 / 4, 1);
  });

  it('shows a priority sponsor about three times as often as each of the others in its category', () => {
    // The gym has its own card on every load, whatever the cafes do.
    const { shown } = share([sponsor('a'), sponsor('vip', 'cafe', true), sponsor('b'), sponsor('gym', 'gym')]);
    expect(shown.vip / shown.a).toBeGreaterThan(2.8);
    expect(shown.vip / shown.a).toBeLessThan(3.2);
    expect(shown.vip / shown.b).toBeGreaterThan(2.8);
    expect(shown.vip / shown.b).toBeLessThan(3.2);
    expect(shown.a + shown.b + shown.vip).toBe(LOADS);
    expect(shown.gym).toBe(LOADS);
  });

  it('always puts priority in front, and rotates who comes next', () => {
    const three = [sponsor('gym', 'gym'), sponsor('tutor', 'tutoring'), sponsor('vip', 'cafe', true)];
    expect(share(three).first).toEqual({ vip: LOADS });

    const second = Array.from({ length: 50 }, (_, seed) => pickSponsors(three, dice(seed))[1].id);
    expect(new Set(second)).toEqual(new Set(['gym', 'tutor']));
  });

  it('rotates every place when nobody has priority', () => {
    const { first } = share(['cafe', 'gym', 'tutoring'].map((kind) => sponsor(kind, kind)));
    for (const kind of ['cafe', 'gym', 'tutoring']) expect(first[kind] / LOADS).toBeCloseTo(1 / 3, 1);
  });

  it('gets everybody on screen when there are more categories than cards, priority more often', () => {
    const kinds = ['cafe', 'gym', 'tutoring', 'food', 'print', 'bank'];
    const { shown } = share(kinds.map((kind) => sponsor(kind, kind, kind === 'cafe')));
    for (const kind of kinds.slice(1)) {
      expect(shown[kind]).toBeGreaterThan(LOADS * 0.4);
      expect(shown.cafe).toBeGreaterThan(shown[kind] * 1.5);
    }
  });
});

describe('rowToSponsor', () => {
  it('maps a row, with or without the column migration 0024 adds', () => {
    const row = {
      id: '1',
      name: 'Corner Cafe',
      category: 'cafe',
      logo_url: '/sponsors/corner.png',
      deal_text: '10% off',
      link_url: 'https://corner.example',
      address: '1 Main Street',
    };
    expect(rowToSponsor(row)).toEqual({
      id: '1',
      name: 'Corner Cafe',
      category: 'cafe',
      logoUrl: '/sponsors/corner.png',
      dealText: '10% off',
      linkUrl: 'https://corner.example',
      address: '1 Main Street',
      priority: false,
    });
    expect(rowToSponsor({ ...row, priority: true }).priority).toBe(true);
  });
});

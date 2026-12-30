// src/domain/__tests__/freePills.test.ts
import { describe, it, expect } from 'vitest';
import { freePills, type Pill } from '../freePills';
import { DAY_START_MINUTE, FREE_END_MINUTE } from '../constants';

/** The week strip's own: ten pixels an hour, so 8 AM is 0, noon is 40 and 10 PM is 140. */
const TRACK = { length: 140, dot: 22, gap: 5 };

const at = (hour: number, minute = 0) => hour * 60 + minute;
const w = (start: number, end: number) => ({ start, end });
const pills = (...windows: { start: number; end: number }[]) => freePills(windows, TRACK);

/** What has to be true of every day, whatever is on it. */
function expectClean(drawn: Pill[]) {
  let above = -TRACK.gap;
  for (const pill of drawn) {
    expect(pill.height).toBeGreaterThanOrEqual(TRACK.dot);
    expect(pill.top - above).toBeGreaterThanOrEqual(TRACK.gap);
    // Whole pixels, or two dots of the same size blur differently.
    expect(Number.isInteger(pill.top) && Number.isInteger(pill.height)).toBe(true);
    above = pill.top + pill.height;
  }
  expect(above).toBeLessThanOrEqual(TRACK.length);
}

describe('freePills', () => {
  it('fills the track on a fully free day', () => {
    expect(pills(w(DAY_START_MINUTE, FREE_END_MINUTE))).toEqual([{ top: 0, height: 140 }]);
  });

  it('leaves the track empty when no time is shared', () => {
    expect(pills()).toEqual([]);
  });

  it('puts a long window exactly where it falls in the day', () => {
    expect(pills(w(at(10), at(18)))).toEqual([{ top: 20, height: 80 }]);
  });

  it('draws a 15 minute window as a dot around its own time', () => {
    expect(pills(w(at(14), at(14, 15)))).toEqual([{ top: 50, height: 22 }]);
  });

  it('keeps a short window at the start or the end of the day on the track', () => {
    expect(pills(w(at(8), at(8, 15)))).toEqual([{ top: 0, height: 22 }]);
    expect(pills(w(at(21, 45), at(22)))).toEqual([{ top: 118, height: 22 }]);
  });

  it('draws the same hour at the same height on two different days', () => {
    const tuesday = pills(w(at(8), at(10)), w(at(12), at(13, 30)), w(at(16, 30), at(22)));
    const thursday = pills(w(at(8), at(8, 30)), w(at(16, 30), at(22)));
    expect(tuesday[2]).toEqual({ top: 85, height: 55 });
    expect(thursday[1]).toEqual(tuesday[2]);
  });

  it('grows a short window into the busy time beside it, not into a long neighbour', () => {
    // Half an hour that ends 50 minutes before a free evening. There is room above.
    const [dot, evening] = pills(w(at(12, 40), at(13, 10)), w(at(14), at(22)));
    expect(dot.height).toBe(22);
    expect(Math.abs(evening.top - 60)).toBeLessThanOrEqual(1);
  });

  it('shares the squeeze when a short window has no room on either side', () => {
    const drawn = pills(w(at(8), at(11, 30)), w(at(12, 20), at(12, 50)), w(at(13, 40), at(22)));
    expectClean(drawn);
    expect(drawn[1].height).toBe(22);
    // 11:30 is at 35 and 1:40 PM at 57, ten pixels short of what a dot and two
    // gaps need. Both neighbours give some, the longer one less.
    const morning = 35 - (drawn[0].top + drawn[0].height);
    const evening = drawn[2].top - 57;
    expect(evening).toBeGreaterThan(0);
    expect(morning).toBeGreaterThan(evening);
    expect(morning).toBeLessThan(10);
  });

  it('keeps five windows apart and in order', () => {
    const drawn = pills(
      w(at(8), at(8, 30)),
      w(at(10), at(11)),
      w(at(12, 30), at(13)),
      w(at(14, 30), at(16)),
      w(at(18), at(22))
    );
    expect(drawn).toHaveLength(5);
    expectClean(drawn);
    expect(drawn[4].top + drawn[4].height).toBe(140);
  });

  it('joins the two closest windows when there are more than the track can hold', () => {
    // Only 50 minutes between the third and the fourth, two hours or more between the rest.
    const drawn = pills(
      w(at(8), at(8, 30)),
      w(at(10, 30), at(11)),
      w(at(13), at(14)),
      w(at(14, 50), at(15, 50)),
      w(at(18), at(18, 30)),
      w(at(20, 30), at(21))
    );
    expect(drawn).toHaveLength(5);
    expectClean(drawn);
    expect(drawn.map((p) => p.height > TRACK.dot)).toEqual([false, false, true, false, false]);
  });

  it('does not care what order the windows come in, or whether two touch', () => {
    expect(pills(w(at(18), at(22)), w(at(8), at(10)), w(at(10), at(12)))).toEqual([
      { top: 0, height: 40 },
      { top: 100, height: 40 },
    ]);
  });

  it('stays clean for every split of a day into free and busy hours', () => {
    // Every pattern of twelve 70 minute slots, free or not.
    for (let pattern = 0; pattern < 2 ** 12; pattern += 1) {
      const windows = Array.from({ length: 12 }, (_, i) => i)
        .filter((i) => pattern & (1 << i))
        .map((i) => w(at(8) + i * 70, at(8) + (i + 1) * 70));
      const drawn = freePills(windows, TRACK);
      let above = -TRACK.gap;
      let clean = drawn.length > 0 === windows.length > 0;
      for (const { top, height } of drawn) {
        clean &&= height >= TRACK.dot && top - above >= TRACK.gap && Number.isInteger(top) && Number.isInteger(height);
        above = top + height;
      }
      if (!clean || above > TRACK.length) throw new Error(`pattern ${pattern}: ${JSON.stringify(drawn)}`);
    }
  });
});

// src/domain/__tests__/waiting.test.ts
import { describe, expect, it } from 'vitest';
import { fractionAt, nextWait, readStep, secondsLeft, startWait } from '../waiting';

describe('the bar while Omnivox is busy', () => {
  it('follows the clock when every step takes as long as it said', () => {
    const steps = [2000, 5000, 1000];
    const total = 8000;
    let now = 0;
    let wait = null as ReturnType<typeof nextWait> | null;
    for (const [i, ms] of steps.entries()) {
      wait = nextWait(wait, { step: 'x', ms, left: steps.slice(i).reduce((a, b) => a + b) }, now);
      expect(fractionAt(wait, now + ms / 2)).toBeCloseTo((now + ms / 2) / total, 1);
      expect(secondsLeft(wait, now + ms / 2)).toBe(Math.ceil((total - now - ms / 2) / 1000));
      now += ms;
    }
  });

  it('never goes back and is never full before it is done, however wrong the guess was', () => {
    let wait = startWait(0);
    let last = 0;
    let now = 0;
    // Far too slow, far too fast, and more to do than was said at first.
    for (const [ms, left, took] of [[1000, 1000, 9000], [5000, 20_000, 100], [2000, 15_000, 30_000], [500, 500, 4000]]) {
      wait = nextWait(wait, { step: 'x', ms, left }, now);
      for (let t = 0; t <= took; t += took / 20) {
        const at = fractionAt(wait, now + t);
        expect(at).toBeGreaterThanOrEqual(last);
        expect(at).toBeLessThan(1);
        last = at;
      }
      now += took;
    }
    expect(secondsLeft(wait, now)).toBe(0);
  });

  it('takes a step only when it makes sense', () => {
    expect(readStep({ omnivox: 'progress', step: 'week', ms: 10, left: 20 })).toEqual({ step: 'week', ms: 10, left: 20 });
    for (const bad of [null, {}, { step: 1, ms: 1, left: 1 }, { step: 'x', ms: 0, left: 1 }, { step: 'x', ms: 2, left: 1 }, { step: 'x', ms: 1, left: Infinity }, { step: 'x', ms: NaN, left: 1 }]) expect(readStep(bad)).toBeNull();
  });
});

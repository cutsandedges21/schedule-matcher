// src/domain/__tests__/reel.test.ts
import { describe, expect, it } from 'vitest';
import { FACES, SPIN_FACES, faceAt, heldTurn, isDrag, rollAt, rollMs, swipeTurn } from '../reel';

describe('swipeTurn', () => {
  it('turns up for a swipe up and down for a swipe down', () => {
    expect(swipeTurn(0, -30, -0.1)).toBe(1);
    expect(swipeTurn(0, 30, 0.1)).toBe(-1);
  });

  it('needs 14 pixels, or less when it is quick', () => {
    expect(swipeTurn(0, -13, -0.1)).toBe(0);
    expect(swipeTurn(0, -14, -0.1)).toBe(1);
    expect(swipeTurn(0, -7, -0.8)).toBe(1);
    expect(swipeTurn(0, -3, -0.8)).toBe(0);
  });

  it('allows the arc of a thumb, not a swipe sideways', () => {
    expect(swipeTurn(-24, -20, -0.3)).toBe(1);
    expect(swipeTurn(60, -20, -0.3)).toBe(0);
  });

  it('is nothing when the finger was quickly on its way back', () => {
    expect(swipeTurn(0, -20, 0.6)).toBe(0);
  });
});

describe('isDrag', () => {
  it('leaves the shake of a tap alone', () => {
    expect(isDrag(9)).toBe(false);
    expect(isDrag(-20)).toBe(true);
  });
});

describe('heldTurn', () => {
  it('goes along with the finger, the other way up', () => {
    expect(heldTurn(-8, 32)).toBeCloseTo(0.25, 1);
    expect(heldTurn(8, 32)).toBeCloseTo(-0.25, 1);
  });

  it('never passes the next word', () => {
    expect(heldTurn(-500, 32)).toBeLessThanOrEqual(0.9);
    expect(heldTurn(500, 32)).toBeGreaterThanOrEqual(-0.9);
  });
});

describe('faceAt', () => {
  const faces = Array.from({ length: FACES }, (_, i) => i);

  it('has one whole face in the middle at every stop, and it is the right word', () => {
    for (let place = -11; place <= 11; place++) {
      const whole = faces.filter((face) => faceAt(face, place).height > 0.999);
      expect(whole).toHaveLength(1);
      expect(faceAt(whole[0], place).down).toBeCloseTo(0);
      expect(whole[0] % 2).toBe(Math.abs(place % 2));
    }
  });

  // Two words over each other is what Safari made of a real 3D drum.
  it('never puts two words over each other', () => {
    for (let place = -5; place <= 5; place += 0.01) {
      const seen = faces.map((face) => faceAt(face, place)).filter(({ height }) => height > 0);
      seen.sort((a, b) => a.down - b.down);
      for (let i = 1; i < seen.length; i++) expect(seen[i].down - seen[i - 1].down).toBeGreaterThan(0.2);
    }
  });

  it('changes ends only while it is gone', () => {
    for (let place = -5; place <= 5; place += 0.01) {
      const [now, next] = [faceAt(0, place), faceAt(0, place + 0.01)];
      if (Math.abs(next.down - now.down) > 0.1) expect([now.height, next.height]).toEqual([0, 0]);
    }
  });
});

describe('rollAt', () => {
  const steps = Array.from({ length: 201 }, (_, i) => i / 200);

  it('starts where the finger left it and stops exactly on a face', () => {
    expect(rollAt(0.4, 5, 0)).toBeCloseTo(0.4);
    expect(rollAt(0.4, 5, 1)).toBe(5);
  });

  it('goes a little too far, in either direction, and comes back', () => {
    const up = steps.map((u) => rollAt(0, 5, u));
    expect(Math.max(...up)).toBeGreaterThan(5.1);
    expect(Math.max(...up)).toBeLessThan(5.25);
    expect(Math.min(...steps.map((u) => rollAt(0, -5, u)))).toBeLessThan(-5.1);
  });

  // A jump would show as a word skipping on the reel.
  it('never jumps', () => {
    for (let i = 1; i < steps.length; i++) {
      expect(Math.abs(rollAt(0, 5, steps[i]) - rollAt(0, 5, steps[i - 1]))).toBeLessThan(0.06);
    }
  });

  it('stays put when it is already there', () => {
    expect(steps.every((u) => rollAt(3, 3, u) === 3)).toBe(true);
  });
});

it('spins to the other word, and takes longer over it than over one face', () => {
  expect(SPIN_FACES % 2).toBe(1);
  expect(rollMs(0, SPIN_FACES)).toBeGreaterThan(rollMs(0, 1));
});

// src/features/tour/__tests__/place.test.ts
import { describe, expect, it } from 'vitest';
import { around, blend, ease, GAP, lightOn, MARGIN, PAD, placeCard, scrollFor, type Box } from '../place';

const box = (x: number, y: number, w: number, h: number, r = 0): Box => ({ x, y, w, h, r });
const view = { w: 1280, h: 860 };
const card = { w: 344, h: 230 };
const overlaps = (light: Box, at: { x: number; y: number }) =>
  at.x < light.x + light.w && at.x + card.w > light.x && at.y < light.y + light.h && at.y + card.h > light.y;

describe('lightOn', () => {
  const area = { left: 4, top: 4, right: 386, bottom: 600 };

  it('leaves air around the target and follows its corners', () => {
    expect(lightOn(box(50, 50, 100, 60, 20), area)).toEqual(box(50 - PAD, 50 - PAD, 100 + 2 * PAD, 60 + 2 * PAD, 20 + PAD));
  });

  it('stays inside its area, however big the target', () => {
    const light = lightOn(box(0, -40, 390, 2000), area);
    expect(light).toMatchObject({ x: 4, y: 4, w: 382, h: 596 });
  });

  it('is never rounder than a pill', () => {
    const light = lightOn(box(50, 50, 200, 44, 9999), area);
    expect(light.r).toBe(light.h / 2);
  });
});

describe('placeCard', () => {
  it.each([
    ['beside, on the right', box(40, 100, 400, 300)],
    ['beside, on the left', box(800, 100, 440, 300)],
    ['underneath', box(160, 100, 960, 300)],
    ['on top', box(160, 560, 960, 260)],
  ])('goes %s without covering the light', (_where, light) => {
    const at = placeCard(light, card, view);
    expect(overlaps(light, at)).toBe(false);
    expect(at.x).toBeGreaterThanOrEqual(MARGIN);
    expect(at.y).toBeGreaterThanOrEqual(MARGIN);
    expect(at.x + card.w).toBeLessThanOrEqual(view.w - MARGIN);
    expect(at.y + card.h).toBeLessThanOrEqual(view.h - MARGIN);
  });

  it('takes the bottom corner when the light is everywhere', () => {
    expect(placeCard(box(100, 84, 1080, 760), card, view)).toEqual({
      x: view.w - card.w - MARGIN,
      y: view.h - card.h - MARGIN,
    });
  });

  it('stays on the screen while the light is still below it', () => {
    const at = placeCard(box(120, 900, 960, 0), card, view);
    expect(at.y + card.h).toBeLessThanOrEqual(view.h - MARGIN);
  });

  it('keeps its distance', () => {
    expect(placeCard(box(40, 100, 400, 300), card, view).x).toBe(440 + GAP);
  });
});

describe('scrollFor', () => {
  const free = { top: 12, bottom: 600 };

  it('leaves a target alone that is already in view', () => {
    expect(scrollFor(box(0, 100, 300, 200), free)).toBe(0);
  });

  it('puts one from further down in the middle', () => {
    const by = scrollFor(box(0, 900, 300, 200), free);
    expect(900 - by + 100).toBe((free.top + free.bottom) / 2);
  });

  it('shows the top of one that does not fit', () => {
    const by = scrollFor(box(0, 900, 300, 1200), free);
    expect(900 - PAD - by).toBe(free.top);
  });
});

it('draws one box around several', () => {
  expect(around([box(10, 20, 100, 40, 20), box(50, 80, 200, 30, 6)])).toEqual(box(10, 20, 240, 90, 20));
});

it('moves from one box to the other and stops there', () => {
  expect(blend(box(0, 0, 10, 10), box(100, 50, 20, 30, 8), ease(0))).toEqual(box(0, 0, 10, 10));
  expect(blend(box(0, 0, 10, 10), box(100, 50, 20, 30, 8), ease(4))).toEqual(box(100, 50, 20, 30, 8));
});

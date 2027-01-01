// src/features/tour/__tests__/place.test.ts
import { describe, expect, it } from 'vitest';
import { allBut, around, GAP, glide, lightOn, MARGIN, PAD, placeCard, scrollFor, type Box, type Glide } from '../place';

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

describe('allBut', () => {
  const sheet = 'M0 0H9999V9999H0z';

  it('cuts a round hole where the light is', () => {
    expect(allBut(box(10, 20, 100, 60, 8))).toBe(
      `${sheet}M18 20h84a8 8 0 0 1 8 8v44a8 8 0 0 1 -8 8h-84a8 8 0 0 1 -8 -8v-44a8 8 0 0 1 8 -8z`
    );
  });

  it('leaves no corner sticking out of a hole that is nearly shut', () => {
    expect(allBut(box(0, 0, 4, 10, 20))).toContain('M2 0h0a2 2');
    expect(allBut(box(50, 50, 0, 0, 20))).toBe(sheet);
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

describe('glide', () => {
  const FRAME = 1000 / 60;
  /** Every place it is at on the way there, a frame at a time. */
  const path = (it: Glide, goal: number, frames = 120, ms = FRAME) => {
    const places = [it.at];
    for (let i = 0; i < frames && !glide(it, goal, ms); i++) places.push(it.at);
    return [...places, it.at];
  };
  const steps = (places: number[]) => places.slice(1).map((p, i) => p - places[i]);

  it('goes one way only, and ends exactly there, within a second', () => {
    const places = path({ at: 0, speed: 0 }, 500);
    expect(places.at(-1)).toBe(500);
    expect(Math.min(...steps(places))).toBeGreaterThanOrEqual(0);
    expect(places.length * FRAME).toBeLessThan(1000);
  });

  it('never changes speed with a jolt', () => {
    const moves = [0, ...steps(path({ at: 0, speed: 0 }, 500))];
    const jolts = moves.slice(1).map((m, i) => Math.abs(m - moves[i]));
    expect(Math.max(...jolts)).toBeLessThan(500 * 0.04);
  });

  it('keeps going at the same speed when the goal changes on the way', () => {
    const it = { at: 0, speed: 0 };
    for (let i = 0; i < 6; i++) glide(it, 500, FRAME);
    const { at, speed } = it;
    glide(it, 900, 1);
    expect(it.at - at).toBeCloseTo(speed, 0);
    expect(it.speed).toBeGreaterThan(speed);
  });

  it('keeps a light on a page that is moving, whatever the frame rate', () => {
    // From a target at 100 on a page at 0, to one at 900 that ends up at 300.
    const scroll = { at: 0, speed: 0 };
    const light = { at: 100, speed: 0 };
    let before = 100;
    for (const ms of [8, 8, 33, 16, 16, 50, 16, 8, 8, 16, 16, 16, 33, 16, 16]) {
      glide(scroll, 600, ms);
      glide(light, 300, ms);
      const onPage = scroll.at + light.at;
      expect(onPage).toBeGreaterThanOrEqual(before);
      expect(onPage).toBeLessThanOrEqual(900);
      before = onPage;
    }
  });
});

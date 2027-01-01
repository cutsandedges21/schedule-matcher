// src/features/tour/place.ts
//
// Where the light and the card go. Plain arithmetic on boxes in screen
// pixels, so it can be tested without a browser.

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Corner radius. */
  r: number;
}

export interface Size {
  w: number;
  h: number;
}

/** Air between the light and what it is on. */
export const PAD = 8;
/** Between the light and the card. */
export const GAP = 16;
/** Between the card and the edge of the window. */
export const MARGIN = 20;

const between = (low: number, value: number, high: number) => Math.max(low, Math.min(value, Math.max(low, high)));

/** One box around several. */
export function around(boxes: readonly Box[]): Box {
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return {
    x,
    y,
    w: Math.max(...boxes.map((b) => b.x + b.w)) - x,
    h: Math.max(...boxes.map((b) => b.y + b.h)) - y,
    r: Math.max(...boxes.map((b) => b.r)),
  };
}

/**
 * The light around a target: a little larger, with corners that follow it, and
 * never past the edges it is given. A thing touching the side of the screen
 * keeps its light on screen instead of losing two of its corners.
 */
export function lightOn(target: Box, area: { left: number; top: number; right: number; bottom: number }): Box {
  const x = Math.max(area.left, target.x - PAD);
  const y = Math.max(area.top, target.y - PAD);
  const w = Math.max(0, Math.min(area.right, target.x + target.w + PAD) - x);
  const h = Math.max(0, Math.min(area.bottom, target.y + target.h + PAD) - y);
  return { x, y, w, h, r: Math.min(Math.max(14, target.r + PAD), w / 2, h / 2) };
}

/** All of the screen but the light, as a path to cut the dark along. */
export function allBut({ x, y, w, h, r }: Box): string {
  const c = Math.max(0, Math.min(r, w / 2, h / 2));
  const corner = (dx: number, dy: number) => `a${c} ${c} 0 0 1 ${dx * c} ${dy * c}`;
  const hole = `M${x + c} ${y}h${w - 2 * c}${corner(1, 1)}v${h - 2 * c}${corner(-1, 1)}h${2 * c - w}${corner(-1, -1)}v${2 * c - h}${corner(1, -1)}z`;
  return `M0 0H9999V9999H0z${w > 0 && h > 0 ? hole : ''}`;
}

/** Beside the light if there is room, else under or over it, else over a corner of it. */
export function placeCard(light: Box, card: Size, view: Size): { x: number; y: number } {
  const right = view.w - card.w - MARGIN;
  const bottom = view.h - card.h - MARGIN;
  const level = between(MARGIN, light.y, bottom);
  const middle = between(MARGIN, light.x + light.w / 2 - card.w / 2, right);

  if (light.x + light.w + GAP <= right) return { x: light.x + light.w + GAP, y: level };
  if (light.x - GAP - card.w >= MARGIN) return { x: light.x - GAP - card.w, y: level };
  if (light.y + light.h + GAP <= bottom) return { x: middle, y: light.y + light.h + GAP };
  if (light.y - GAP - card.h >= MARGIN) return { x: middle, y: Math.min(light.y - GAP - card.h, bottom) };
  return { x: right, y: bottom };
}

/**
 * How far to scroll so the target sits in the part of the window the card
 * leaves free. Nothing if it is already all there. One too tall for the space
 * shows its top.
 */
export function scrollFor(target: Box, free: { top: number; bottom: number }): number {
  const top = target.y - PAD;
  const bottom = target.y + target.h + PAD;
  if (top >= free.top && bottom <= free.bottom) return 0;
  const room = free.bottom - free.top;
  const height = bottom - top;
  return height >= room ? top - free.top : top - free.top - (room - height) / 2;
}

/** A number on its way somewhere, and how fast it is going, per millisecond. */
export interface Glide {
  at: number;
  speed: number;
}

/** Most of the way in a third of a second, and there in two thirds. */
export const MOVE = 0.0105;
/** For the light going out when its page goes away. */
export const CLOSE = 0.026;

/**
 * One frame closer to the goal. It sets off gently, slows down gently and never
 * goes past, like a spring in oil. Everything that moves at the same time uses
 * the same pace, so the page, the light and the card stay together. And a goal
 * that changes on the way bends the path instead of starting it over.
 * True once it is there.
 */
export function glide(it: Glide, goal: number, ms: number, pace = MOVE): boolean {
  const away = it.at - goal;
  const push = it.speed + pace * away;
  const left = Math.exp(-pace * ms);
  it.at = goal + (away + push * ms) * left;
  it.speed = (it.speed - pace * push * ms) * left;
  if (Math.abs(it.at - goal) > 0.3 || Math.abs(it.speed) > 0.02) return false;
  settle(it, goal);
  return true;
}

/** There at once. */
export function settle(it: Glide, goal: number): void {
  it.at = goal;
  it.speed = 0;
}

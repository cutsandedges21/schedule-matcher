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

/** Part of the way from one box to another. */
export function blend(from: Box, to: Box, t: number): Box {
  const mix = (a: number, b: number) => a + (b - a) * t;
  return { x: mix(from.x, to.x), y: mix(from.y, to.y), w: mix(from.w, to.w), h: mix(from.h, to.h), r: mix(from.r, to.r) };
}

/** Fast off the mark, soft at the end. */
export const ease = (t: number) => 1 - (1 - between(0, t, 1)) ** 3;

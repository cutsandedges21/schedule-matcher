// src/domain/freePills.ts
//
// Where a day's free windows sit on their capsule in Compare's week strip.
import { DAY_START_MINUTE, FREE_END_MINUTE } from './constants';
import { clipIntervals, mergeIntervals } from './intervals';
import type { Interval } from './types';

/** All in whole pixels. */
export interface PillTrack {
  /** The whole day, 8 AM to 10 PM. */
  length: number;
  /** The least a pill can be: as tall as it is wide, so a short window is a dot and never a line. */
  dot: number;
  /** The least space between two pills. */
  gap: number;
}

export interface Pill {
  top: number;
  height: number;
}

/**
 * Every window as a whole pill, as close to the clock as that allows.
 *
 * Half an hour is five pixels on a phone, so the clock cannot always win. A
 * window too short to draw grows to a dot around its own middle, and pills that
 * end up too close push each other apart, the longer one giving way less. Long
 * windows therefore keep their real edges, which is what makes Tuesday
 * comparable to Thursday.
 *
 * Nothing is left out for being short: `computeGroupFree` already drops what is
 * too short to use, and every pill here is a row in the list under the strip.
 */
export function freePills(windows: readonly Interval[], { length, dot, gap }: PillTrack): Pill[] {
  const day = { start: DAY_START_MINUTE, end: FREE_END_MINUTE };
  const step = dot + gap;
  const shown = atMost(Math.floor((length + gap) / step), mergeIntervals(clipIntervals(windows, day)));

  // Take away the room that the dots and gaps above an edge need at the least,
  // and "far enough apart" turns into "in the right order".
  const place = (minute: number) => ((minute - day.start) / (day.end - day.start)) * length;
  const edges = shown.flatMap(({ start, end }, i) => [
    { at: place(start) - i * step, weight: end - start },
    { at: place(end) - i * step - dot, weight: end - start },
  ]);
  const spare = length + gap - shown.length * step;
  const settled = inOrder(edges).map((at) => Math.round(Math.min(Math.max(at, 0), spare)));

  return shown.map((_, i) => ({
    top: settled[2 * i] + i * step,
    height: settled[2 * i + 1] - settled[2 * i] + dot,
  }));
}

/** More windows than there is room for: the two with the least class between them are drawn as one. */
function atMost(count: number, windows: Interval[]): Interval[] {
  const out = [...windows];
  while (out.length > count) {
    let closest = 1;
    for (let i = 2; i < out.length; i += 1) {
      if (out[i].start - out[i - 1].end < out[closest].start - out[closest - 1].end) closest = i;
    }
    out.splice(closest - 1, 2, { start: out[closest - 1].start, end: out[closest].end });
  }
  return out;
}

/** The nearest rising sequence: edges that have crossed meet at their weighted average. */
function inOrder(edges: readonly { at: number; weight: number }[]): number[] {
  const groups: { at: number; weight: number; size: number }[] = [];
  for (const edge of edges) {
    let group = { ...edge, size: 1 };
    for (let above = groups[groups.length - 1]; above && above.at > group.at; above = groups[groups.length - 1]) {
      groups.pop();
      const weight = above.weight + group.weight;
      group = {
        at: (above.at * above.weight + group.at * group.weight) / weight,
        weight,
        size: above.size + group.size,
      };
    }
    groups.push(group);
  }
  return groups.flatMap(({ at, size }) => Array<number>(size).fill(at));
}

// src/domain/reel.ts
//
// How the Schedule tab turns like the reel of a slot machine
// (components/NavReel). A place on the reel is counted in faces: 0 is the first
// word, 1 the second, 2 the first again, and so on in both directions.

/** Odd, so a spin always stops on the other word. */
export const SPIN_FACES = 5;

const SWIPE_PX = 14;
const FLICK_PX = 6;
const FLICK_PX_PER_MS = 0.35;

/**
 * Which way a finger that just let go turned the reel: 1 for up, -1 for down, 0
 * for no swipe. `dx` and `dy` are how far it went and `speed` how fast it was
 * still going down the screen, in pixels per millisecond.
 */
export function swipeTurn(dx: number, dy: number, speed: number): 1 | -1 | 0 {
  // A thumb swipes in an arc, so it may go a little more sideways than up.
  if (Math.abs(dy) < Math.abs(dx) * 0.75) return 0;
  const quick = Math.abs(speed) >= FLICK_PX_PER_MS;
  const onItsWayBack = quick && speed * dy < 0;
  if (onItsWayBack || Math.abs(dy) < (quick ? FLICK_PX : SWIPE_PX)) return 0;
  return dy < 0 ? 1 : -1;
}

/** Whether a finger went too far for a tap, even if it came back. */
export const isDrag = (dy: number) => Math.abs(dy) >= SWIPE_PX;

/** How many faces the reel turns under a finger: along with it, but never past the next word. */
export function heldTurn(dy: number, faceHeight: number): number {
  return -0.9 * Math.tanh(dy / faceHeight / 0.9);
}

/** Faces on the drum. The one going out of sight at the top is the next one in at the bottom. */
export const FACES = 4;

/**
 * Where a face sits when the reel stands at `place`: how far below the middle,
 * in drum radiuses, and how much of its height is left as it turns away. Worked
 * out here and drawn flat: Safari shows the back of a drum made with CSS 3D
 * through its front.
 */
export function faceAt(face: number, place: number): { down: number; height: number } {
  const off = ((((face - place + FACES / 2) % FACES) + FACES) % FACES) - FACES / 2;
  const angle = (off * Math.PI) / 4;
  // Past the edge of the window. Gone altogether, because this is where it changes ends.
  return { down: Math.sin(angle), height: Math.abs(off) >= 1.5 ? 0 : Math.cos(angle) };
}

/** The part of a roll before it first reaches its stop, and the part of that at full speed. */
const BRAKED = 0.74;
const RUN = 0.3;

/**
 * Where a roll is, `u` going from 0 to 1: at full speed, braking hard, a little
 * too far, and rattling into place.
 */
export function rollAt(from: number, to: number, u: number): number {
  if (u >= 1) return to;
  const way = to - from;
  const past = Math.sign(way) * Math.min(Math.abs(way) * 0.08, 0.17);
  if (u < BRAKED) {
    const s = u / BRAKED;
    const speed = 2 / (1 + RUN);
    const done = s < RUN ? speed * s : 1 - (speed * (1 - s) ** 2) / (2 * (1 - RUN));
    return from + (way + past) * done;
  }
  const s = (u - BRAKED) / (1 - BRAKED);
  return to + past * Math.cos(1.5 * Math.PI * s) * (1 - s);
}

/** A spin, or a short turn to the word next to it. */
export const rollMs = (from: number, to: number) => (Math.abs(to - from) > 1.5 ? 700 : 300);

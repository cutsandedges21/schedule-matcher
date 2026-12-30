// src/lib/arrive.ts
//
// How a new screen comes in: its parts rise into place one after the other,
// top to bottom. Short, because it happens on every tap.

const RISE_MS = 280;
const STEP_MS = 25;
/** The last screen is mostly gone by then, so two titles are never read at once. */
const AFTER_MS = 50;
/** Everything past this many parts comes in together, so a long list is not a long wait. */
const STEPS = 7;
const RISE_PX = 14;
const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';

const NONE: ReadonlySet<Element> = new Set();

/** The parts of a screen that can be seen: headings, cards, rows. Not the big boxes around them. */
function parts(element: Element, known: ReadonlySet<Element>, depth = 0): HTMLElement[] {
  if (!(element instanceof HTMLElement) || element.hasAttribute('data-waiting')) return [];
  const { top, bottom, height } = element.getBoundingClientRect();
  if (height === 0 || top > window.innerHeight || bottom < 0) return [];

  const inside = [...element.children];
  // Already there on the last screen, like a space's header above its tabs.
  if (known.has(element)) return inside.flatMap((child) => parts(child, known, depth));

  const box = element.tagName === 'MAIN' || element.tagName === 'UL' || height > window.innerHeight * 0.45;
  const laidOut = inside.length > 0 && inside.every((child) => !/absolute|fixed/.test(getComputedStyle(child).position));
  if (box && laidOut && depth < 6) return inside.flatMap((child) => parts(child, known, depth + 1));
  return [element];
}

/** Brings in what is new under `roots`, leaving alone anything in `known`. */
export function arrive(roots: Iterable<Element>, known: ReadonlySet<Element> = NONE): void {
  if (!('animate' in Element.prototype)) return;
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

  [...roots]
    .flatMap((root) => parts(root, known))
    .forEach((part, i) => {
      // Moving a box would carry along anything pinned to the screen inside it.
      const flat = still || part.querySelector('.fixed') !== null;
      part.animate(
        flat
          ? [{ opacity: 0 }, { opacity: 1 }]
          : [{ opacity: 0, transform: `translateY(${RISE_PX}px)` }, { opacity: 1, transform: 'none' }],
        { duration: RISE_MS, delay: AFTER_MS + (still ? 0 : Math.min(i, STEPS) * STEP_MS), easing: EASE, fill: 'backwards' }
      );
    });
}

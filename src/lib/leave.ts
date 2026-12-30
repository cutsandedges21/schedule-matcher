// src/lib/leave.ts
//
// How the last screen goes: what React just took out of the page is put back
// for a moment, where it was, and fades out over the new one.
//
// The browser has a feature for this, `startViewTransition`. It crashed
// Safari's engine on an ordinary tap from Spaces to Home, and two quick taps
// could leave Chrome on the wrong screen, so this does without it.

const LEAVE_MS = 110;

interface Spot {
  element: HTMLElement;
  box: DOMRect;
}

export interface LastScreen {
  /** Everything that was on it, so what is still there can be left alone. */
  known: ReadonlySet<Element>;
  /** What might be about to go. */
  spots: Spot[];
  /** Its colours, for the theme that gives each page its own. */
  look: DOMStringMap;
}

let leaving: HTMLElement | null = null;

function clear() {
  leaving?.remove();
  leaving = null;
}

/** Call before the next screen is drawn. */
export function lookAtScreen(): LastScreen {
  clear();
  const mains = [...document.querySelectorAll<HTMLElement>('main')];
  // A whole page, or the part of a space that is under its header.
  const parts = mains.flatMap((main) => [main, ...(main.children as Iterable<Element>)]);
  return {
    known: new Set(document.querySelectorAll('body *')),
    spots: parts
      .filter((element): element is HTMLElement => element instanceof HTMLElement)
      .map((element) => ({ element, box: element.getBoundingClientRect() })),
    look: { ...document.documentElement.dataset },
  };
}

/** Call once the next screen is in the page. */
export function leave({ spots, look }: LastScreen): void {
  if (!('animate' in Element.prototype)) return;
  // React lets go of the outermost element only, so that one has no parent now.
  const gone = spots.filter(({ element }) => !element.isConnected && element.parentElement === null);
  if (gone.length === 0) return;

  const layer = document.createElement('div');
  layer.className = 'screen-leaving';
  layer.inert = true;
  layer.setAttribute('aria-hidden', 'true');
  Object.assign(layer.dataset, look);
  for (const { element, box } of gone) {
    // A radio button here would switch off one with the same name on the new screen.
    element.querySelectorAll('input[name]').forEach((input) => input.removeAttribute('name'));
    Object.assign(element.style, {
      position: 'absolute',
      margin: '0',
      top: `${box.top}px`,
      left: `${box.left}px`,
      width: `${box.width}px`,
    });
    layer.append(element);
  }
  document.body.append(layer);
  leaving = layer;
  const fade = layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: LEAVE_MS, easing: 'ease-out', fill: 'forwards' });
  fade.onfinish = fade.oncancel = () => {
    if (leaving === layer) clear();
  };
}

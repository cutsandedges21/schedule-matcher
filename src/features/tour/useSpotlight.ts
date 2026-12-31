// src/features/tour/useSpotlight.ts
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { around, blend, ease, lightOn, MARGIN, placeCard, scrollFor, type Box, type Size } from './place';

const MOVE_MS = 380;
/** The light closes this fast when its page goes away. */
const CLOSE_MS = 160;
/** How long after arriving the page may still be filling in and pushing things around. */
const SETTLE_MS = 1500;
/** After this the card goes on without a light. Only a page that failed takes this long. */
const GIVE_UP_MS = 6000;
/** A phone's own bars slide in and out by less than this. More is the phone being turned, or the window made smaller. */
const TURNED_PX = 120;
/** Under the desktop header, which stays on top while the page scrolls. */
const HEADER = 84;

export interface Stop {
  /** Changes with every stop, so the light knows to move. */
  key: string;
  /** False while the page it is on is still being opened. */
  here: boolean;
  /** Nothing to light up: a card in the middle of the screen. */
  target: string | readonly string[] | null;
  press?: string;
}

interface Refs {
  light: RefObject<HTMLDivElement | null>;
  card: RefObject<HTMLDivElement | null>;
}

const isShown = (el: Element) => {
  const { width, height } = el.getBoundingClientRect();
  return width > 0 && height > 0 && getComputedStyle(el).visibility !== 'hidden';
};

/** Only in the app itself: the last screen is still fading out elsewhere in the page. */
function findOne(selector: string): HTMLElement | null {
  const all = document.querySelectorAll<HTMLElement>(`#root :is(${selector})`);
  return [...all].find(isShown) ?? null;
}

/** All of them, or none: a light on half of what the card talks about would jump when the rest came in. */
function find(target: string | readonly string[]): HTMLElement[] {
  const found = (typeof target === 'string' ? [target] : target).map(findOne);
  return found.every((el) => el !== null) ? found : [];
}

function boxOf(el: HTMLElement): Box {
  const { x, y, width, height } = el.getBoundingClientRect();
  // A plain wrapper around one thing is as round as that thing. And a pill asks
  // for far more radius than it can use, which a light around two pills could.
  let round: Element = el;
  while (round.childElementCount === 1 && !parseFloat(getComputedStyle(round).borderTopLeftRadius)) round = round.children[0];
  const inner = round.getBoundingClientRect();
  const fills = Math.abs(inner.width - width) < 2 && Math.abs(inner.height - height) < 2;
  const r = fills ? parseFloat(getComputedStyle(round).borderTopLeftRadius) || 0 : 0;
  return { x, y, w: width, h: height, r: Math.min(r, width / 2, height / 2) };
}

/** In a bar that stays put, so scrolling would not bring it any closer. */
function isPinned(el: HTMLElement): boolean {
  for (let at: HTMLElement | null = el; at; at = at.parentElement) {
    const { position } = getComputedStyle(at);
    if (position === 'fixed') return true;
    if (position === 'sticky' && at.tagName === 'HEADER') return true;
  }
  return false;
}

/**
 * Keeps the light on its target and the card out of its way, by looking again
 * every frame: pages fill in, scroll and turn sideways while a stop is on
 * screen. The styles are written straight to the two elements, so React is not
 * asked to draw sixty times a second.
 */
export function useSpotlight({ stop, wide, light, card }: { stop: Stop; wide: boolean } & Refs): void {
  const latest = useRef({ stop, wide });
  useLayoutEffect(() => {
    latest.current = { stop, wide };
  });

  useEffect(() => {
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const root = document.getElementById('root');

    /** Where the light is drawn, and the card on a wide window. */
    let shown: Box | null = null;
    let cardAt: { x: number; y: number } | null = null;
    let from: { light: Box; card: { x: number; y: number } | null } | null = null;
    let movedAt = 0;
    let closing = false;

    let key = '';
    let since = 0;
    let elements: HTMLElement[] = [];
    let foundAt = 0;
    let pinned = false;
    let pressed = false;
    let scrolledTo: number | null = null;
    let raised = 0;
    let before: Size | null = null;
    let frame = 0;

    const move = (now: number) => {
      if (shown) from = { light: shown, card: cardAt };
      movedAt = now;
    };

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const { stop: at, wide: isWide } = latest.current;
      const cardEl = card.current;
      const lightEl = light.current;
      if (!cardEl || !lightEl) return;

      if (at.key !== key) {
        key = at.key;
        since = now;
        elements = [];
        pressed = false;
        scrolledTo = null;
        closing = false;
      }

      // ---- What to light up.
      if (elements.some((el) => !el.isConnected || !isShown(el))) elements = [];
      if (at.here && at.target !== null && elements.length === 0) {
        if (at.press && !pressed) {
          const button = findOne(at.press);
          if (button) {
            pressed = true;
            button.click();
          }
        }
        if (!at.press || pressed) elements = find(at.target);
        if (elements.length > 0) {
          foundAt = now;
          closing = false;
          move(now);
          // Closed until now, so it opens out of the middle of what it is on.
          if (from && from.light.w < 2) {
            const { x, y, w, h } = around(elements.map(boxOf));
            from.light = { x: x + w / 2, y: y + h / 2, w: 0, h: 0, r: 0 };
          }
        }
      }

      const view: Size = { w: document.documentElement.clientWidth, h: window.innerHeight };
      const size: Size = { w: cardEl.offsetWidth, h: cardEl.offsetHeight };
      const middle = { x: (view.w - size.w) / 2, y: Math.max(MARGIN, (view.h - size.h) / 2) };
      const target = elements.length > 0 ? around(elements.map(boxOf)) : null;

      // Everything has moved, so bring the target back into view like on arriving.
      if (before && (before.w !== view.w || Math.abs(before.h - view.h) > TURNED_PX)) {
        foundAt = now;
        scrolledTo = null;
        before = view;
      }
      before ??= view;

      // ---- The page under it.
      // Looked up again while things settle: what floats on a phone is part of the page on a wide window.
      if (target && now - foundAt < SETTLE_MS) pinned = elements.every(isPinned);
      const low = target !== null && pinned && target.y > view.h / 2;
      if (!isWide) {
        // Room to scroll the end of a page out from under the card.
        const room = `${size.h}px`;
        if (root && root.style.paddingBottom !== room) root.style.paddingBottom = room;
        // Over a bar at the bottom, or whatever floats just above it.
        const next = low ? Math.round(view.h - target.y + 8) : 0;
        if (next !== raised) {
          raised = next;
          cardEl.style.setProperty('--lift', `${raised}px`);
        }
      }
      const beside = target !== null && (target.x + target.w + size.w + 60 < view.w || target.x - size.w - 60 > 0);
      const free = isWide
        ? { top: HEADER, bottom: beside ? view.h - MARGIN : view.h - size.h - 2 * MARGIN }
        : { top: 12, bottom: view.h - size.h - 28 };
      if (target && !pinned && now - foundAt < SETTLE_MS) {
        const by = scrollFor(target, free);
        if (Math.abs(by) > 2) {
          const end = document.documentElement.scrollHeight - view.h;
          const to = Math.round(Math.max(0, Math.min(window.scrollY + by, end)));
          // Asked for once per place. Asking again every frame would never get there.
          if (scrolledTo === null || Math.abs(to - scrolledTo) > 4) {
            scrolledTo = to;
            window.scrollTo({ top: to, behavior: still ? 'auto' : 'smooth' });
          }
        }
      }

      // ---- The light.
      let aim: Box;
      if (target) {
        aim = lightOn(target, { left: 4, top: 4, right: view.w - 4, bottom: isWide || low ? view.h - 4 : view.h - size.h - 20 });
      } else {
        // Closed, where it was. On nothing at all it stays that way.
        if (shown && !closing) {
          closing = true;
          move(now);
        }
        const at = from?.light ?? { x: view.w / 2, y: view.h / 2, w: 0, h: 0, r: 0 };
        aim = { x: at.x + at.w / 2, y: at.y + at.h / 2, w: 0, h: 0, r: 0 };
      }
      const through = still ? 1 : ease((now - movedAt) / (target ? MOVE_MS : CLOSE_MS));
      shown = blend(from?.light ?? aim, aim, through);
      lightEl.style.transform = `translate(${shown.x}px, ${shown.y}px)`;
      lightEl.style.width = `${shown.w}px`;
      lightEl.style.height = `${shown.h}px`;
      lightEl.style.borderRadius = `${shown.r}px`;
      lightEl.style.setProperty('--ring', shown.w > 2 && shown.h > 2 ? '1' : '0');

      // ---- The card. On a phone it is pinned to the bottom by its own classes.
      const lost = at.target !== null && target === null && at.here && now - since > GIVE_UP_MS;
      if (isWide) {
        const waiting = at.target !== null && target === null && !lost;
        const goal = target ? placeCard(aim, size, view) : waiting && cardAt ? cardAt : middle;
        const begin = from?.card ?? goal;
        cardAt = waiting
          ? goal
          : { x: begin.x + (goal.x - begin.x) * through, y: begin.y + (goal.y - begin.y) * through };
        cardEl.style.transform = `translate(${Math.round(cardAt.x)}px, ${Math.round(cardAt.y)}px)`;
      } else {
        cardAt = null;
        cardEl.style.transform = '';
      }
      cardEl.dataset.settled = String(target !== null ? through === 1 : at.target === null || lost);
    };

    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      if (root) root.style.paddingBottom = '';
    };
  }, [light, card]);
}

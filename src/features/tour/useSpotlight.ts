// src/features/tour/useSpotlight.ts
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { allBut, around, CLOSE, glide, lightOn, MARGIN, MOVE, placeCard, scrollFor, settle, type Box, type Glide, type Size } from './place';

/** A frame that took longer than this, while a page was being drawn, does not make anything jump to catch up. */
const LONGEST_MS = 32;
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
  /** The page it is on. */
  page: string;
  /** False while that page is still being opened. */
  here: boolean;
  /** Nothing to light up: a card in the middle of the screen. */
  target: string | readonly string[] | null;
  press?: string;
}

interface Refs {
  dark: RefObject<HTMLDivElement | null>;
  /** The white line around the hole in the dark. */
  light: RefObject<HTMLDivElement | null>;
  card: RefObject<HTMLDivElement | null>;
  /** The part of the card whose length differs from stop to stop. */
  words: RefObject<HTMLDivElement | null>;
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

const SIDES = ['x', 'y', 'w', 'h', 'r'] as const;
const still = (): Glide => ({ at: 0, speed: 0 });

/**
 * Keeps the light on its target and the card out of its way, by looking again
 * every frame: pages fill in, scroll and turn sideways while a stop is on
 * screen. The styles are written straight to the elements, so React is not
 * asked to draw sixty times a second.
 *
 * The page is scrolled from here too, a frame at a time, instead of by the
 * browser. Its own smooth scrolling runs on a curve nobody else can follow, so
 * the light went down with the page and came back up, on every move.
 */
export function useSpotlight({ stop, wide, dark, light, card, words }: { stop: Stop; wide: boolean } & Refs): void {
  const latest = useRef({ stop, wide });
  useLayoutEffect(() => {
    latest.current = { stop, wide };
  });

  useEffect(() => {
    const jumps = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const root = document.getElementById('root');

    // ---- What moves, and where it is right now.
    const lit: Record<keyof Box, Glide> = { x: still(), y: still(), w: still(), h: still(), r: still() };
    const scroll = still();
    const lift = still();
    const length = still();
    let cardAt: { x: Glide; y: Glide } | null = null;

    // ---- Where it is going.
    /** Null while the page stays where it is. */
    let pageTo: number | null = null;
    /** The middle of the light as it goes out. */
    let shut: Box | null = { x: window.innerWidth / 2, y: window.innerHeight / 2, w: 0, h: 0, r: 0 };
    let cardTo: { x: number; y: number } | null = null;
    let liftTo = 0;

    let key = '';
    let page = '';
    /** The light has not been on this page yet. */
    let fresh = true;
    let since = 0;
    let elements: HTMLElement[] = [];
    let foundAt = 0;
    let pinned = false;
    let pressed = false;
    let before: Size | null = null;
    let last = 0;
    let frame = 0;

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const { stop: at, wide: isWide } = latest.current;
      const cardEl = card.current;
      const darkEl = dark.current;
      const lightEl = light.current;
      if (!cardEl || !darkEl || !lightEl) return;
      const ms = Math.min(LONGEST_MS, Math.max(0, now - last));
      last = now;
      const go = (it: Glide, goal: number, pace = MOVE): boolean => {
        if (!jumps) return glide(it, goal, ms, pace);
        settle(it, goal);
        return true;
      };

      if (at.key !== key) {
        key = at.key;
        since = now;
        elements = [];
        pressed = false;
      }
      if (at.page !== page) {
        page = at.page;
        fresh = true;
        pageTo = null;
      }

      // ---- What to light up.
      let arrived = false;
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
        arrived = elements.length > 0;
        if (arrived) foundAt = now;
      }

      // ---- How long the card is, now and once its new words have all their room.
      const view: Size = { w: document.documentElement.clientWidth, h: window.innerHeight };
      const wordsEl = words.current;
      const full = (wordsEl?.firstElementChild as HTMLElement | null | undefined)?.offsetHeight ?? 0;
      const size: Size = { w: cardEl.offsetWidth, h: cardEl.offsetHeight - (wordsEl?.offsetHeight ?? 0) + full };

      // Everything has moved, so bring the target back into view like on arriving.
      if (before && (before.w !== view.w || Math.abs(before.h - view.h) > TURNED_PX)) {
        foundAt = now;
        before = view;
      }
      before ??= view;
      // Always as much, so a shorter card never takes room away at the end of a page and moves it.
      const room = isWide ? '' : `${view.h}px`;
      if (root && root.style.paddingBottom !== room) root.style.paddingBottom = room;

      // ---- The page under it, and the target as it will be once the page is there.
      const settling = now - foundAt < SETTLE_MS;
      let target = elements.length > 0 ? around(elements.map(boxOf)) : null;
      // Looked up again while things settle: what floats on a phone is part of the page on a wide window.
      if (target && settling) pinned = elements.every(isPinned);
      const low = target !== null && pinned && target.y > view.h / 2;
      if (target && !pinned) {
        const rest = pageTo ?? window.scrollY;
        target = { ...target, y: target.y + window.scrollY - rest };
        const beside = target.x + target.w + size.w + 60 < view.w || target.x - size.w - 60 > 0;
        const free = isWide
          ? { top: HEADER, bottom: beside ? view.h - MARGIN : view.h - size.h - 2 * MARGIN }
          : { top: 12, bottom: view.h - size.h - 28 };
        const by = settling ? scrollFor(target, free) : 0;
        const end = document.documentElement.scrollHeight - view.h;
        const to = Math.round(Math.max(0, Math.min(rest + by, end)));
        if (Math.abs(by) > 2 && Math.abs(to - rest) > 1) {
          target = { ...target, y: target.y + rest - to };
          if (arrived && (fresh || lit.w.at < 2)) {
            // Nobody was following anything here, so the page opens in the right place.
            pageTo = null;
            window.scrollTo({ top: to, behavior: 'instant' });
          } else {
            if (pageTo === null) settle(scroll, window.scrollY);
            pageTo = to;
          }
        }
      }
      if (arrived) fresh = false;

      // ---- The light.
      let aim: Box;
      if (target) {
        shut = null;
        aim = lightOn(target, { left: 4, top: 4, right: view.w - 4, bottom: isWide || low ? view.h - 4 : view.h - size.h - 20 });
        // It was out, so it opens from the middle of what it is on.
        if (arrived && lit.w.at < 2) {
          settle(lit.x, aim.x + aim.w / 2);
          settle(lit.y, aim.y + aim.h / 2);
        }
      } else {
        // Out, where it was. On nothing at all it stays that way.
        shut ??= { x: lit.x.at + lit.w.at / 2, y: lit.y.at + lit.h.at / 2, w: 0, h: 0, r: 0 };
        aim = shut;
      }

      // ---- One step for everything that moves.
      let there = true;
      for (const side of SIDES) there = go(lit[side], aim[side], target ? MOVE : CLOSE) && there;
      if (pageTo !== null) {
        const done = go(scroll, pageTo);
        window.scrollTo({ top: scroll.at, behavior: 'instant' });
        if (done) pageTo = null;
        else there = false;
      }
      const spot: Box = { x: lit.x.at, y: lit.y.at, w: Math.max(0, lit.w.at), h: Math.max(0, lit.h.at), r: Math.max(0, lit.r.at) };
      const open = spot.w > 2 && spot.h > 2;
      darkEl.style.clipPath = open ? `path(evenodd, "${allBut(spot)}")` : '';
      lightEl.style.transform = `translate(${spot.x}px, ${spot.y}px)`;
      lightEl.style.width = `${spot.w}px`;
      lightEl.style.height = `${spot.h}px`;
      lightEl.style.borderRadius = `${spot.r}px`;
      lightEl.style.visibility = open ? '' : 'hidden';

      // ---- The card. Longer words push its top up and leave its buttons where they are.
      if (wordsEl) {
        if (length.at === 0) settle(length, full);
        const grown = go(length, full);
        wordsEl.style.height = grown ? '' : `${length.at}px`;
        wordsEl.style.overflow = grown ? '' : 'hidden';
        there = grown && there;
      } else {
        settle(length, 0);
      }
      const lost = at.target !== null && target === null && at.here && now - since > GIVE_UP_MS;
      const waiting = at.target !== null && target === null && !lost;
      if (isWide) {
        if (target) cardTo = placeCard(aim, size, view);
        else if (!waiting || !cardTo) cardTo = { x: (view.w - size.w) / 2, y: Math.max(MARGIN, (view.h - size.h) / 2) };
        cardAt ??= { x: { at: cardTo.x, speed: 0 }, y: { at: cardTo.y, speed: 0 } };
        const across = go(cardAt.x, Math.round(cardTo.x));
        const down = go(cardAt.y, Math.round(cardTo.y));
        there = across && down && there;
        cardEl.style.transform = `translate(${cardAt.x.at}px, ${cardAt.y.at}px)`;
      } else {
        // Over a bar at the bottom, or whatever floats just above it.
        cardAt = null;
        if (!waiting) liftTo = target && low ? Math.round(view.h - target.y + 8) : 0;
        there = go(lift, liftTo) && there;
        cardEl.style.transform = `translateY(${-lift.at}px)`;
      }
      cardEl.dataset.settled = String(target !== null ? there : at.target === null || lost);
    };

    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      if (root) root.style.paddingBottom = '';
    };
  }, [dark, light, card, words]);
}

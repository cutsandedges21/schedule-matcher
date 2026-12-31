// src/components/NavReel.tsx
import { useEffect, useId, useLayoutEffect, useRef, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { NavTab } from '@/domain/navTabs';
import { FACES, SPIN_FACES, faceAt, heldTurn, isDrag, rollAt, rollMs, swipeTurn } from '@/domain/reel';
import './navReel.css';

/** The two words take turns around the drum. */
const DRUM = Array.from({ length: FACES }, (_, face) => face);
/** Close together, so there is always a word in the window, but the next one waits just outside it (navReel.css). */
const FACE_PX = 24;
const RADIUS = FACE_PX / 2 / Math.tan(Math.PI / 8);
/** Far enough to be a swipe and not a finger resting. */
const MOVED_PX = 4;
/** The browser may still send the tap that ends a swipe. */
const TAP_AFTER_MS = 400;
/** Only the end of a swipe says how fast it was. */
const SPEED_MS = 80;

function turned(face: number, place: number): string {
  const { down, height } = faceAt(face, place);
  return `translateY(${(down * RADIUS).toFixed(3)}px) scaleY(${height.toFixed(4)})`;
}
const still = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

interface Roll {
  from: number;
  to: number;
  /** One for each face, all started together. */
  animations: Animation[];
}

interface Finger {
  id: number;
  x: number;
  y: number;
  /** Where the reel and the finger were when it took hold of the reel. */
  held: { place: number; y: number } | null;
  dragged: boolean;
  trail: { y: number; at: number }[];
}

/**
 * A tab with a second word behind the first, like the reel of a slot machine.
 * A swipe up or down opens the other word's page at once and spins the reel to
 * it. A tap is the tab it always was, so on the other page it leads back.
 */
export default function NavReel({ tab, other, onOther, active }: { tab: NavTab; other: NavTab; onOther: boolean; active: boolean }) {
  const navigate = useNavigate();
  const hint = useId();
  const link = useRef<HTMLAnchorElement>(null);
  const drum = useRef<HTMLSpanElement>(null);
  /** The face the reel stands on, or is on its way to. Even is `tab`, odd is `other`. */
  const stop = useRef(onOther ? 1 : 0);
  /** Where it is while nothing is rolling. */
  const place = useRef(stop.current);
  const roll = useRef<Roll | null>(null);
  const finger = useRef<Finger | null>(null);
  const swipedAt = useRef(-Infinity);

  const faces = () => [...(drum.current?.children ?? [])] as HTMLElement[];

  function put(next: number) {
    place.current = next;
    faces().forEach((element, face) => (element.style.transform = turned(face, next)));
  }

  /** Stops a roll where it is, and says where that was. */
  function hold(): number {
    const now = roll.current;
    if (now) {
      const time = Number(now.animations[0].currentTime ?? 0);
      roll.current = null;
      put(rollAt(now.from, now.to, time / rollMs(now.from, now.to)));
      now.animations.forEach((animation) => animation.cancel());
    }
    return place.current;
  }

  function rollTo(to: number) {
    const from = hold();
    stop.current = to;
    put(to);
    const element = drum.current;
    if (!element || from === to || !('animate' in element)) return;
    if (still()) {
      if (Math.abs(to - from) >= 1) element.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
      return;
    }
    const places = Array.from({ length: 41 }, (_, i) => rollAt(from, to, i / 40));
    const animations = faces().map((element, face) =>
      element.animate(
        places.map((at) => ({ transform: turned(face, at) })),
        { duration: rollMs(from, to) }
      )
    );
    roll.current = { from, to, animations };
    animations[0].onfinish = () => {
      if (roll.current?.animations === animations) roll.current = null;
    };
  }

  function flip(turn: 1 | -1) {
    rollTo(stop.current + turn * SPIN_FACES);
    navigate(onOther ? tab.to : other.to);
  }

  // The word follows the page, however the student got there. After a flip it is already on its way.
  useLayoutEffect(() => {
    if (Math.abs(stop.current % 2) !== (onOther ? 1 : 0)) rollTo(stop.current + (onOther ? 1 : -1));
  }, [onOther]);

  // Chrome takes a flick for the start of a scroll, and then ignores the next
  // tap. React's own onTouchMove is not allowed to stop that.
  useEffect(() => {
    const element = link.current;
    const claim = (event: TouchEvent) => {
      if (finger.current?.dragged && event.cancelable) event.preventDefault();
    };
    element?.addEventListener('touchmove', claim, { passive: false });
    return () => element?.removeEventListener('touchmove', claim);
  }, []);

  function onPointerDown(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0) return;
    swipedAt.current = -Infinity;
    const { pointerId: id, clientX: x, clientY: y } = event;
    finger.current = { id, x, y, held: null, dragged: false, trail: [{ y, at: performance.now() }] };
  }

  function onPointerMove(event: PointerEvent) {
    const f = finger.current;
    if (!f || f.id !== event.pointerId) return;
    const { clientY: y } = event;
    const now = performance.now();
    f.trail = [...f.trail.filter(({ at }) => now - at < SPEED_MS), { y, at: now }];
    f.dragged ||= isDrag(y - f.y);
    if (!f.held) {
      if (Math.abs(y - f.y) < MOVED_PX) return;
      f.held = { place: hold(), y };
      event.currentTarget.setPointerCapture?.(f.id);
    }
    if (!still()) put(f.held.place + heldTurn(y - f.held.y, FACE_PX));
  }

  function onPointerUp(event: PointerEvent) {
    const f = finger.current;
    if (!f || f.id !== event.pointerId) return;
    finger.current = null;
    const [first] = f.trail;
    const last = f.trail[f.trail.length - 1];
    const speed = last.at > first.at ? (last.y - first.y) / (last.at - first.at) : 0;
    const turn = event.type === 'pointerup' ? swipeTurn(event.clientX - f.x, event.clientY - f.y, speed) : 0;
    if (turn !== 0 || f.dragged) swipedAt.current = performance.now();
    if (turn !== 0) flip(turn);
    else if (f.held) rollTo(stop.current);
  }

  function onClick(event: MouseEvent) {
    if (performance.now() - swipedAt.current < TAP_AFTER_MS) {
      event.preventDefault();
      return;
    }
    if (!onOther || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    flip(1);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    if (!event.repeat) flip(event.key === 'ArrowUp' ? 1 : -1);
  }

  return (
    <>
      <Link
        ref={link}
        to={tab.to}
        aria-label={onOther ? `${other.label}, back to ${tab.label}` : tab.label}
        aria-describedby={hint}
        aria-current={active ? 'page' : undefined}
        aria-keyshortcuts="ArrowUp ArrowDown"
        draggable={false}
        className={`nav-reel flex h-12 items-center justify-center rounded-full text-[15px] font-semibold transition-colors ${
          active ? 'text-night' : 'text-ink'
        }`}
        data-active={active || undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClick={onClick}
        onKeyDown={onKeyDown}
      >
        <span aria-hidden className="nav-reel-glass">
          <span ref={drum} className="nav-reel-drum">
            {DRUM.map((face) => (
              <span key={face} style={{ transform: turned(face, place.current) }}>
                {face % 2 === 0 ? tab.label : other.label}
              </span>
            ))}
          </span>
        </span>
      </Link>
      <span id={hint} hidden>
        The up and down arrow keys switch between {tab.label} and {other.label}.
      </span>
    </>
  );
}

// src/domain/waiting.ts
//
// The bar while Omnivox is busy. The login server says which step starts, how
// long that step usually takes and how long is left in all. In between, the bar
// moves with the clock. It never goes back, and it is never full too early.

export interface Step {
  step: string;
  /** How long this step usually takes. */
  ms: number;
  /** How long until everything is done, this step included. */
  left: number;
}

export interface Wait extends Step {
  /** Where the bar stood when this step began, 0 to 1. */
  from: number;
  at: number;
}

/** Until the login server says better: Omnivox has to open first. */
const OPENING: Step = { step: 'open', ms: 2500, left: 2500 };
/** A step that takes longer than usual slows down from here on. */
const ON_TIME = 0.9;

export function startWait(now: number): Wait {
  return { ...OPENING, from: 0, at: now };
}

export function nextWait(before: Wait | null, step: Step, now: number): Wait {
  return { ...step, from: before ? fractionAt(before, now) : 0, at: now };
}

/** How full the bar is, 0 to 1. */
export function fractionAt(wait: Wait, now: number): number {
  const through = Math.max(0, now - wait.at) / wait.ms;
  const done = through <= ON_TIME ? through : 1 - (1 - ON_TIME) * Math.exp(-(through - ON_TIME));
  return wait.from + (1 - wait.from) * Math.min(1, wait.ms / wait.left) * done;
}

/** Whole seconds, or 0 when it should have been done by now. */
export function secondsLeft(wait: Wait, now: number): number {
  return Math.ceil((wait.left - Math.min(wait.ms, Math.max(0, now - wait.at))) / 1000);
}

const WORDS: Record<string, string> = {
  open: 'Opening Omnivox…',
  check: 'Logging you in…',
  code: 'Checking your code…',
  events: 'Getting your tests and due dates…',
  save: 'Putting it all in the app…',
};
/** The other steps are the pages on the way to the class schedule. */
export const waitWords = (step: string): string => WORDS[step] ?? 'Getting your class times…';

/** Only what we expect: this comes from another page. */
export function readStep(value: unknown): Step | null {
  const { step, ms, left } = (value ?? {}) as Partial<Record<keyof Step, unknown>>;
  if (typeof step !== 'string' || typeof ms !== 'number' || typeof left !== 'number') return null;
  return ms > 0 && left >= ms && Number.isFinite(left) ? { step, ms, left } : null;
}

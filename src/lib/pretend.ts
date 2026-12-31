// src/lib/pretend.ts
//
// While the tutorial runs, the real screens show an example week. This is the
// switch: the database client and the clock both look here first. Nothing is
// saved meanwhile, and nothing is left when it is switched off.
import { forget } from './remembered';

export interface Pretend {
  /** The moment the example week is at. */
  now: number;
  /** The answer to a request, or null for one the real server has to hear. */
  answer: (url: string, init?: RequestInit) => Response | null;
}

let current: Pretend | null = null;

export function pretending(): Pretend | null {
  return current;
}

/** Everything remembered goes too: the example must not show up in the real app, nor the other way round. */
export function pretend(next: Pretend | null): void {
  current = next;
  forget('everything');
}

/** The time, for every screen that says something about today. */
export function nowMs(): number {
  return current?.now ?? Date.now();
}

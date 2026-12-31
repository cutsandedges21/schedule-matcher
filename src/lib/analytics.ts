// src/lib/analytics.ts
import { TIME_ZONE, todayIn } from '@/domain/zonedTime';
import { pretending } from './pretend';
import { supabase } from './supabase';

/**
 * Phase 0 instrumentation — see supabase/migrations/0009_app_events.sql and
 * §6 of docs/superpowers/specs/2026-08-17-monetization-design.md. At the
 * bottom, the views and clicks we report to sponsors (0022).
 *
 * Two rules govern everything in this file.
 *
 * **Analytics never breaks the app.** Every call is fire-and-forget and
 * swallows its own errors. A student whose schedule will not load because a
 * counting table is missing, or because an ad blocker ate the request, is a
 * catastrophically bad trade for a metric. This also means the client can ship
 * before migration 0009 is applied: the inserts just fail quietly until the
 * table exists.
 *
 * **Never chain `.select()`.** `app_events` has an insert policy and no select
 * policy on purpose, and so does `sponsor_events`. supabase-js sends `Prefer: return=minimal` only when you
 * do not ask for the row back; asking turns every write into a 401 and loses
 * the entire dataset silently. There is no test that would catch this, which is
 * why it is written on both sides.
 */

type EventKind = 'open' | 'compare_pair' | 'compare_group';

async function insert(table: string, row: Record<string, string | number | null>): Promise<void> {
  try {
    // No .select(). See the header.
    const { error } = await supabase.from(table).insert(row);

    // supabase-js *resolves* with `{ error }` rather than throwing, so a
    // rejected insert — a missing table, a failed RLS check — never reaches the
    // catch below and would otherwise vanish without trace. Production stays
    // silent on purpose. Development must not: "app_events is empty" and
    // "analytics has been broken for a week" look identical from the SQL
    // editor, and the empty table is the expected state early on, which is
    // exactly when a real fault is easiest to miss.
    if (error && import.meta.env.DEV) {
      console.warn(`[analytics] ${table} was not recorded:`, error.message);
    }
  } catch (caught) {
    // Network-level failure: offline, blocked by an extension, DNS. Same rule.
    if (import.meta.env.DEV) {
      console.warn(`[analytics] ${table} failed to send:`, caught);
    }
  }
}

const record = (userId: string, kind: EventKind, friendCount?: number) =>
  insert('app_events', { user_id: userId, kind, friend_count: friendCount ?? null });

/**
 * `localStorage` throws rather than returning null in Safari private browsing
 * and when a profile blocks site data, and it is absent entirely in some
 * embedded webviews. Treat any failure as "no memory of a previous open",
 * which costs at worst one duplicate row a day.
 */
function readStore(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStore(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* ignore — see readStore */
  }
}

const OPEN_KEY_PREFIX = 'sm:lastOpenLogged:';

/**
 * One 'open' row per user per local calendar day.
 *
 * Retention is measured in days active, so a second row on the same day adds
 * nothing and a student who leaves the PWA open on their home screen would
 * otherwise write one on every resume. Keyed by user id, so two test accounts
 * sharing a browser each get counted.
 *
 * The date is the *local* day for the same reason terms.ts reads local time:
 * a Montreal student opening the app at 9pm should count for that evening, not
 * for tomorrow.
 */
export function logAppOpen(userId: string): void {
  const now = new Date();
  const today = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  const key = `${OPEN_KEY_PREFIX}${userId}`;

  if (readStore(key) === today) return;
  writeStore(key, today);
  void record(userId, 'open');
}

/** The 1:1 view at `/compare/:username`, which is free at every tier. */
export function logComparePair(userId: string): void {
  void record(userId, 'compare_pair');
}

/**
 * A group compare the student actually looked at, sized by friends excluding
 * themselves.
 *
 * Callers are responsible for only firing this once the selection has settled
 * and the grid has rendered — ComparePage debounces it. Logging every
 * intermediate state would record 1, then 2, then 3 as a student builds a
 * group of three, and inflate exactly the small sizes the two-friend cap
 * question turns on.
 */
export function logCompareGroup(userId: string, friendCount: number): void {
  if (friendCount < 1) return;
  void record(userId, 'compare_group', friendCount);
}

const VIEWS_KEY_PREFIX = 'sm:sponsorViews:';

/**
 * One view per sponsor per student per day. The database has the same rule (a
 * unique index), so remembering it here only saves the requests: a second phone
 * on the same day, or storage that is blocked, sends one that is turned down.
 * Both go by the date in Montreal.
 */
export function logSponsorView(userId: string, sponsorId: string): void {
  // The one in the tutorial is made up.
  if (pretending()) return;
  const key = `${VIEWS_KEY_PREFIX}${userId}`;
  const today = todayIn(TIME_ZONE, Date.now());
  const [day, ...ids] = (readStore(key) ?? '').split(' ');
  const counted = day === today ? ids : [];

  if (counted.includes(sponsorId)) return;
  writeStore(key, [today, ...counted, sponsorId].join(' '));
  void insert('sponsor_events', { sponsor_id: sponsorId, user_id: userId, event_type: 'view' });
}

/** Every tap on a sponsor's button. */
export function logSponsorClick(userId: string, sponsorId: string): void {
  void insert('sponsor_events', { sponsor_id: sponsorId, user_id: userId, event_type: 'click' });
}

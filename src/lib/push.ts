// src/lib/push.ts
//
// Web push for this one browser, done the way Land's phone app does it
// (windows-dynamic-island, phone/web/src/push.ts). The server half is
// migration 0021 and supabase/functions/deliver-notifications.
import { supabase } from './supabase';
import { throwIfError } from './supabaseErrors';
import { isStandalone } from './installPrompt';
import { detectInstallPlatform } from '@/domain/platform';

/** Public by design, like the Supabase anon key. Unset means push is not switched on for this deploy. */
const VAPID_PUBLIC_KEY: string = import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '';

export const PUSH_CONFIGURED = VAPID_PUBLIC_KEY !== '';

export type PushState =
  /** No key in this build: nothing to offer anyone. */
  | 'unavailable'
  /** A browser that cannot do it, like an iPhone before iOS 16.4. */
  | 'unsupported'
  /** iPhone and iPad only allow push from the home-screen app. */
  | 'needs-install'
  /** Refused earlier. Only the browser's own settings can undo it. */
  | 'blocked'
  | 'off'
  | 'on';

function supported(): boolean {
  return (
    PUSH_CONFIGURED &&
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

/** iPads say they are a Mac. No Mac has a touch screen. */
export function isAppleTouch(): boolean {
  return (
    detectInstallPlatform(navigator.userAgent) === 'ios' ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  );
}

// Whether this student wants pushes on this browser, and whether we have asked.
// Per student, because phones get borrowed: signing out ends the pushes, and
// signing back in brings them back without asking again.
const wantedKey = (userId: string) => `sm:push:${userId}`;
const askedKey = (userId: string) => `sm:push-asked:${userId}`;

/** Storage throws in some private windows, where push does not work either. */
function hasFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function setFlag(key: string, on: boolean): void {
  try {
    if (on) localStorage.setItem(key, '1');
    else localStorage.removeItem(key);
  } catch {
    /* see hasFlag */
  }
}

export const pushAsked = (userId: string): boolean => hasFlag(askedKey(userId));
export const setPushAsked = (userId: string): void => setFlag(askedKey(userId), true);

async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration('/');
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/** A subscription only takes pushes signed with the key it was made for. */
function madeForOurKey(subscription: PushSubscription): boolean {
  const key = subscription.options.applicationServerKey;
  if (!key) return true;
  const has = new Uint8Array(key);
  const want = keyToBytes(VAPID_PUBLIC_KEY);
  return has.length === want.length && has.every((byte, i) => byte === want[i]);
}

export async function getPushState(userId: string): Promise<PushState> {
  if (!PUSH_CONFIGURED) return 'unavailable';
  if (isAppleTouch() && !isStandalone()) return 'needs-install';
  if (!supported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  if (Notification.permission !== 'granted' || !hasFlag(wantedKey(userId))) return 'off';
  const subscription = await currentSubscription();
  return subscription && madeForOurKey(subscription) ? 'on' : 'off';
}

export function keyToBytes(base64url: string): Uint8Array {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/** This browser's subscription for our key: the one it has, or a new one. */
async function subscribe(): Promise<PushSubscription> {
  await navigator.serviceWorker.register('/sw.js');
  const registration = await navigator.serviceWorker.ready;
  const existing = await registration.pushManager.getSubscription();
  if (existing && madeForOurKey(existing)) return existing;
  await existing?.unsubscribe();
  return registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: keyToBytes(VAPID_PUBLIC_KEY),
  });
}

async function save(subscription: PushSubscription): Promise<void> {
  const { keys } = subscription.toJSON();
  if (!keys?.p256dh || !keys.auth) throw new Error('This browser did not finish turning on notifications. Try again.');
  const { error } = await supabase.rpc('save_push_subscription', {
    p_endpoint: subscription.endpoint,
    p_p256dh: keys.p256dh,
    p_auth: keys.auth,
  });
  throwIfError(error, 'Could not turn on notifications. Try again.');
}

/** Call straight from a tap: iOS refuses to show the permission dialog otherwise. */
export async function enablePush(userId: string): Promise<PushState> {
  if (!supported()) return getPushState(userId);
  const permission = await Notification.requestPermission();
  // Whatever the answer, Home has no reason to bring it up after this.
  setPushAsked(userId);
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off';

  let subscription: PushSubscription;
  try {
    subscription = await subscribe();
  } catch {
    // The browser's own words here are "Registration failed - push service error".
    throw new Error('This device could not turn on notifications. Check your connection and try again.');
  }
  try {
    await save(subscription);
  } catch (caught) {
    // Left in place it would read as "on" while the server knows nothing.
    await subscription.unsubscribe();
    throw caught;
  }
  setFlag(wantedKey(userId), true);
  return 'on';
}

/** With a student: they turned it off. Without: they are signing out, and it comes back when they do. */
export async function disablePush(userId?: string): Promise<void> {
  if (userId) setFlag(wantedKey(userId), false);
  if (!supported()) return;
  const subscription = await currentSubscription();
  if (!subscription) return;
  await supabase.rpc('delete_push_subscription', { p_endpoint: subscription.endpoint });
  await subscription.unsubscribe();
}

/**
 * On every open: tells the server where this browser is now. Browsers drop and
 * replace subscriptions, and our own key can change. Quiet: a failure costs one
 * device its pushes until the next open, and the notices are in the app anyway.
 */
export async function refreshPush(userId: string): Promise<void> {
  try {
    if (!supported() || Notification.permission !== 'granted') return;
    if (hasFlag(wantedKey(userId))) {
      await save(await subscribe());
    } else {
      // Left by whoever used this browser before. Their notices must not land here.
      await (await currentSubscription())?.unsubscribe();
    }
  } catch {
    /* see above */
  }
}

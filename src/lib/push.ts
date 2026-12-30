// src/lib/push.ts
//
// Web push for this one browser. The server half is migration 0021 and
// supabase/functions/deliver-notifications.
import { supabase } from './supabase';
import { throwIfError } from './supabaseErrors';
import { isStandalone } from './installPrompt';
import { detectInstallPlatform } from '@/domain/platform';

/** Public by design, like the Supabase anon key. Unset means push is not switched on for this deploy. */
const VAPID_PUBLIC_KEY: string = import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '';

export const PUSH_CONFIGURED = VAPID_PUBLIC_KEY !== '';

export type PushState =
  /** No key in this build, or a browser without push. */
  | 'unavailable'
  /** iPhone and iPad only allow push from the home-screen app. */
  | 'needs-install'
  /** Refused earlier. Only the browser's own settings can undo it. */
  | 'blocked'
  | 'off'
  | 'on';

function supported(): boolean {
  return (
    VAPID_PUBLIC_KEY !== '' &&
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration('/');
  return (await registration?.pushManager.getSubscription()) ?? null;
}

export async function getPushState(): Promise<PushState> {
  if (VAPID_PUBLIC_KEY === '') return 'unavailable';
  if (detectInstallPlatform(navigator.userAgent) === 'ios' && !isStandalone()) return 'needs-install';
  if (!supported()) return 'unavailable';
  if (Notification.permission === 'denied') return 'blocked';
  if (Notification.permission !== 'granted') return 'off';
  return (await currentSubscription()) ? 'on' : 'off';
}

async function save(subscription: PushSubscription): Promise<void> {
  const { keys } = subscription.toJSON();
  const { error } = await supabase.rpc('save_push_subscription', {
    p_endpoint: subscription.endpoint,
    p_p256dh: keys?.p256dh ?? '',
    p_auth: keys?.auth ?? '',
  });
  throwIfError(error, 'Could not turn on notifications. Try again.');
}

export function keyToBytes(base64url: string): Uint8Array {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/** Call straight from a tap: iOS refuses to show the permission dialog otherwise. */
export async function enablePush(): Promise<PushState> {
  if (!supported()) return getPushState();
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off';

  await navigator.serviceWorker.register('/sw.js');
  const registration = await navigator.serviceWorker.ready;
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyToBytes(VAPID_PUBLIC_KEY),
    }));
  try {
    await save(subscription);
  } catch (caught) {
    // Left in place it would read as "on" while the server knows nothing.
    await subscription.unsubscribe();
    throw caught;
  }
  return 'on';
}

export async function disablePush(): Promise<void> {
  if (!supported()) return;
  const subscription = await currentSubscription();
  if (!subscription) return;
  await supabase.rpc('delete_push_subscription', { p_endpoint: subscription.endpoint });
  await subscription.unsubscribe();
}

/**
 * Re-registers this browser with whoever is signed in. Subscriptions rotate,
 * and phones change hands. Quiet: a failure costs one device its pushes until
 * the next open, and the notices are in the app either way.
 */
export async function refreshPush(): Promise<void> {
  try {
    if (!supported() || Notification.permission !== 'granted') return;
    const subscription = await currentSubscription();
    if (subscription) await save(subscription);
  } catch {
    /* see above */
  }
}

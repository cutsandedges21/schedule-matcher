// src/lib/staySignedIn.ts
//
// Carries a sign-in into a new home-screen copy of the app.
//
// On an iPhone every copy has storage of its own, and Safari's cookies are the
// one thing a new copy starts with (iOS 17.2 and later, webkit.org/blog/14787).
// So the signed-in copy asks the server for a one-time code, Safari holds it in
// a cookie, and the new copy swaps it for a session of its own the first time
// it opens. If any of it fails, the student signs in with Google as before.
//
// The invite that brought them goes along in the same cookie, or the new copy
// would open on Home. The privacy policy (12.2) says what is in it, so nothing
// else may be added without changing that first.
//
// The code is as good as being signed in. It goes to Safari after the # of an
// address, which no server is sent, and never into the link people can copy.

import { useEffect, useState } from 'react';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { appIconInPath } from '@/domain/appIcons';
import { safariVersion } from '@/domain/platform';
import { isStandalone } from './installPrompt';
import { supabase } from './supabase';
import { peekRedirect, rememberRedirect } from '@/features/auth/redirect';

const COOKIE = 'sm_in';
const ASK_KEY = 'sm:still-in';
/** The same as in 0028_sign_in_codes.sql. */
const LASTS_S = 30 * 60;
const RENEW_MS = 10 * 60_000;
const GIVE_UP_MS = 10_000;

/** Made by this browser's own student, or brought here by an address. */
type From = 'here' | 'link';

/** Only these two pages are worth carrying, and only these characters may go in a cookie. */
const INVITE = /^\/(?:invite|join)\/[A-Za-z0-9_-]{1,64}$/;

function hold(code: string, from: From) {
  const invite = from === 'here' ? (INVITE.exec(peekRedirect())?.[0] ?? '') : '';
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${COOKIE}=${from}.${code}${invite}; Max-Age=${LASTS_S}; Path=/; SameSite=Strict${secure}`;
}

function held(): { code: string; from: From; invite: string } | null {
  const match = /(?:^|; )sm_in=(here|link)\.([0-9a-f]{64})(\/[^;]*)?(?:;|$)/.exec(document.cookie);
  if (!match) return null;
  return { from: match[1] as From, code: match[2], invite: INVITE.exec(match[3] ?? '')?.[0] ?? '' };
}

function letGo() {
  document.cookie = `${COOKIE}=; Max-Age=0; Path=/`;
}

/** Whether a copy added now should open signed in. */
export const newCopyStaysIn = (): boolean => held() !== null && (safariVersion(navigator.userAgent) ?? 0) >= 18;

/** The address of a page, with the code where only the browser sees it. */
export const withCode = (url: string, code: string | null): string => (code ? `${url}#in=${code}` : url);

/** Before anything else reads the address: the code comes out of it and into the cookie. */
export function catchSignInCode() {
  const { pathname, search, hash } = window.location;
  const code = /^#in=([0-9a-f]{64})$/.exec(hash)?.[1];
  if (!code || !appIconInPath(pathname)) return;
  hold(code, 'link');
  window.history.replaceState(null, '', pathname + search);
}

async function newCode(): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return null;
    const { data: code, error } = await supabase.rpc('create_sign_in_code');
    return !error && typeof code === 'string' && /^[0-9a-f]{64}$/.test(code) ? code : null;
  } catch {
    return null;
  }
}

/**
 * A fresh code for as long as a screen about adding the app is open: a new one
 * when someone comes back to it later. With `keep`, this browser holds it for
 * the copy it is about to make.
 */
export function useSignInCode(on: boolean, keep = false): string | null {
  const [code, setCode] = useState<string | null>(null);

  useEffect(() => {
    if (!on) return;
    let gone = false;
    let asked = 0;
    async function ask() {
      if (document.visibilityState !== 'visible' || Date.now() - asked < RENEW_MS) return;
      asked = Date.now();
      const fresh = await newCode();
      if (gone || !fresh) return;
      if (keep) hold(fresh, 'here');
      setCode(fresh);
    }
    void ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      gone = true;
      document.removeEventListener('visibilitychange', ask);
    };
  }, [on, keep]);

  return code;
}

async function swapCode() {
  const mine = held();
  if (!mine || !isStandalone()) return;
  const { data: now } = await supabase.auth.getSession();
  if (now.session) return letGo();
  // First, so that it also survives a code that no longer works and a sign-in with Google.
  rememberRedirect(mine.invite);

  const { data, error } = await supabase.functions.invoke('continue-sign-in', { body: { code: mine.code } });
  // No connection leaves the code for the next time the app opens. An answer uses it up.
  if (error && !(error instanceof FunctionsHttpError)) return;
  letGo();
  if (error || typeof data?.token_hash !== 'string') return;

  // Anyone can write an address with their own code in it, so ask who it is
  // before a schedule ends up in someone else's account.
  if (mine.from === 'link') localStorage.setItem(ASK_KEY, '1');
  const { error: refused } = await supabase.auth.verifyOtp({ token_hash: data.token_hash, type: 'email' });
  if (refused) localStorage.removeItem(ASK_KEY);
}

let arriving: Promise<void> | null = null;

/** The first thing a new copy does. Never fails, and never holds the app up for long. */
export function arriveSignedIn(): Promise<void> {
  arriving ??= Promise.race([
    swapCode().catch(() => {}),
    new Promise<void>((resolve) => setTimeout(resolve, held() ? GIVE_UP_MS : 0)),
  ]);
  return arriving;
}

export function asksWho(): boolean {
  try {
    return localStorage.getItem(ASK_KEY) === '1';
  } catch {
    return false;
  }
}

export function stopAskingWho() {
  try {
    localStorage.removeItem(ASK_KEY);
  } catch {
    /* it asks once more next time */
  }
}

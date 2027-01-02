// src/features/profile/photos.ts
import { useEffect, useSyncExternalStore } from 'react';
import { supabase } from '@/lib/supabase';

/**
 * Everyone's profile photo, looked up by username.
 *
 * A face is drawn in some fifteen places, most of which know a username and
 * nothing else. So each Avatar asks here, the names asked for in the same
 * moment go out as one request, and the answer is shared by every screen.
 *
 * Anything that goes wrong means initials, never an error: this must stay
 * silent on a project where 0025 has not been run.
 */

export const PHOTO_BUCKET = 'avatars';

/** Long enough for a page's lists to finish drawing, too short to notice. */
const GATHER_MS = 30;
/** Usernames go in the address of the request, which cannot be endless. */
const PER_REQUEST = 100;
/** How long an answer is trusted. After that the next screen to need it asks again. */
const FRESH_MS = 5 * 60_000;
/** Some lists pass "?" or "former member". Those are not anybody. */
const USERNAME = /^[a-z0-9_]{3,20}$/;

interface Answer {
  url: string | null;
  at: number;
}

const answers = new Map<string, Answer>();
const queued = new Set<string>();
const asking = new Set<string>();
/** Addresses that would not load, so the same one is not tried straight away again. */
const broken = new Map<string, string>();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function store(username: string, url: string | null) {
  answers.set(username, { url, at: Date.now() });
  listeners.forEach((listener) => listener());
}

/**
 * The address if it is a photo from our own bucket, in that student's own
 * folder, and null for anything else. avatar_url can also hold a Google
 * picture from sign-up, or whatever somebody wrote there by calling the API
 * themselves, and showing one of those would tell its host who is looking.
 */
export function ownPhotoUrl(userId: string, avatarUrl: string | null): string | null {
  const file = avatarUrl?.match(/\/([0-9a-f-]{36}\.jpg)$/)?.[1];
  if (!file) return null;
  const { data } = supabase.storage.from(PHOTO_BUCKET).getPublicUrl(`${userId}/${file}`);
  return data.publicUrl === avatarUrl ? avatarUrl : null;
}

/** For someone who was sent this student's link and has not signed in, so cannot look anybody up. */
export async function invitePhoto(username: string): Promise<string | null> {
  const { data } = await supabase.rpc('friend_invite_photo', { p_username: username });
  const owner = typeof data === 'string' ? /\/([0-9a-f-]{36})\/[^/]+$/.exec(data)?.[1] : undefined;
  return owner ? ownPhotoUrl(owner, data as string) : null;
}

async function lookUp(names: string[]) {
  const started = Date.now();
  const found = new Map<string, string | null>();
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, username, avatar_url')
      .in('username', names)
      .like('avatar_url', `%/${PHOTO_BUCKET}/%`);
    if (error) return;
    for (const row of data as { id: string; username: string; avatar_url: string | null }[]) {
      found.set(row.username, ownPhotoUrl(row.id, row.avatar_url));
    }
    for (const name of names) {
      // The student changed their own photo while this was on its way.
      if ((answers.get(name)?.at ?? 0) > started) continue;
      const url = found.get(name) ?? null;
      store(name, url && url === broken.get(name) ? null : url);
      broken.delete(name);
    }
  } catch {
    // Offline, most likely. Initials stay, and the next screen asks again.
  } finally {
    names.forEach((name) => asking.delete(name));
  }
}

function want(username: string) {
  if (!USERNAME.test(username) || queued.has(username) || asking.has(username)) return;
  const answer = answers.get(username);
  if (answer && Date.now() - answer.at < FRESH_MS) return;

  queued.add(username);
  timer ??= setTimeout(() => {
    timer = undefined;
    const names = [...queued];
    queued.clear();
    names.forEach((name) => asking.add(name));
    for (let i = 0; i < names.length; i += PER_REQUEST) void lookUp(names.slice(i, i + PER_REQUEST));
  }, GATHER_MS);
}

/** This student's photo, or null for initials: not known yet, or there is none. */
export function usePhoto(username: string): string | null {
  useEffect(() => want(username), [username]);
  return useSyncExternalStore(subscribe, () => answers.get(username)?.url ?? null);
}

/** The student just changed their own photo, so every screen has it at once. */
export function rememberPhoto(username: string, url: string | null) {
  store(username, url);
}

/**
 * A photo would not load. Usually it was replaced a moment ago, so ask once
 * for the new address, and show initials meanwhile.
 */
export function photoFailed(username: string, url: string) {
  if (answers.get(username)?.url !== url) return;
  broken.set(username, url);
  answers.delete(username);
  listeners.forEach((listener) => listener());
  want(username);
}

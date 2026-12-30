// src/features/profile/api.ts
import { supabase } from '@/lib/supabase';
import { MISSING_BACKEND_MESSAGE, throwIfError } from '@/lib/supabaseErrors';
import { PHOTO_BUCKET } from './photos';

const bucket = () => supabase.storage.from(PHOTO_BUCKET);

/** 0025 has not been run on this project, so there is nowhere to keep a photo. */
const isMissingBucket = (error: { message?: string }) => /bucket not found/i.test(error.message ?? '');

/**
 * Deletes every photo in the student's folder, except `keep`. The whole folder
 * rather than the last known file: if an earlier clean-up failed, this one
 * catches what it left.
 */
export async function deletePhotos(userId: string, keep?: string): Promise<void> {
  const { data, error } = await bucket().list(userId, { limit: 1000 });
  if (error) {
    if (isMissingBucket(error)) return;
    throw error;
  }
  const old = data.map((file) => `${userId}/${file.name}`).filter((path) => path !== keep);
  if (old.length === 0) return;

  const removed = await bucket().remove(old);
  if (removed.error) throw removed.error;
  // Storage answers "fine" with a shorter list when it was not allowed to
  // delete something. A photo said to be gone has to be gone.
  if (removed.data.length < old.length) throw new Error('Some photos were not deleted.');
}

/**
 * Stores a new photo and makes it the student's picture. Returns its address.
 * The old one goes last, so a failure at any step leaves a working picture.
 */
export async function savePhoto(userId: string, photo: Blob): Promise<string> {
  const failed = 'Could not upload your photo. Check your connection and try again.';
  const path = `${userId}/${crypto.randomUUID()}.jpg`;

  // An hour in caches at most: after that, a removed photo is gone there too.
  const { error } = await bucket().upload(path, photo, { contentType: 'image/jpeg', cacheControl: '3600' });
  if (error) throw new Error(isMissingBucket(error) ? MISSING_BACKEND_MESSAGE : failed);

  const url = bucket().getPublicUrl(path).data.publicUrl;
  const saved = await supabase.from('profiles').update({ avatar_url: url }).eq('id', userId);
  if (saved.error) {
    await bucket().remove([path]).catch(() => {});
    throwIfError(saved.error, failed);
  }

  await deletePhotos(userId, path).catch((caught) => console.error('Old profile photo not deleted:', caught));
  return url;
}

/**
 * Back to initials. The file goes first: if the second step fails, the photo is
 * gone for everyone anyway and the address left behind leads nowhere.
 */
export async function removePhoto(userId: string): Promise<void> {
  try {
    await deletePhotos(userId);
  } catch (caught) {
    console.error('Profile photo not deleted:', caught);
    throw new Error('Could not remove your photo. Check your connection and try again.');
  }
  const { error } = await supabase.from('profiles').update({ avatar_url: null }).eq('id', userId);
  if (error) console.error('Profile photo deleted, but its address was not cleared:', error);
}

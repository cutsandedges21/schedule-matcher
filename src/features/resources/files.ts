// src/features/resources/files.ts
//
// The files behind a space's list (migration 0031). Each one has a row in
// space_resources; the row says what it is, the bucket holds it.
import { cleanFileName, FILE_TYPES, fileType, opensInBrowser } from '@/domain/spaceFiles';
import { supabase } from '@/lib/supabase';
import { isMissingBackend, MISSING_BACKEND_MESSAGE } from '@/lib/supabaseErrors';

const BUCKET = 'space-files';
const bucket = () => supabase.storage.from(BUCKET);

/** An address works for an hour, so one that gets passed on does not work for long. */
const LINK_SECONDS = 60 * 60;
/** How often an open page asks for new addresses. Well inside the hour. */
export const NEW_LINKS_MS = 45 * 60_000;

const isMissingBucket = (error: { message?: string }) => /bucket not found/i.test(error.message ?? '');
/** What the bucket's policies answer: not a member any more, or no room left. */
const isRefused = (error: { message?: string }) => /row-level security/i.test(error.message ?? '');

export interface StoredFile {
  path: string;
  name: string;
  size: number;
}

export async function uploadFile(spaceId: string, file: File): Promise<StoredFile> {
  const name = cleanFileName(file.name);
  const type = fileType(name);
  const path = `${spaceId}/${crypto.randomUUID()}.${type}`;
  const { error } = await bucket().upload(path, file, { contentType: FILE_TYPES[type], cacheControl: '3600' });
  if (error) {
    console.error('File not uploaded:', error);
    if (isMissingBucket(error)) throw new Error(MISSING_BACKEND_MESSAGE);
    if (isRefused(error)) throw new Error('There is no room for more files here. Remove some, or save a link to it instead.');
    throw new Error('Could not upload that file. Check your connection and try again.');
  }
  return { path, name, size: file.size };
}

/** Where each file opens, by path. One that cannot be opened is left out. */
export async function fileLinks(files: readonly { path: string; name: string }[]): Promise<Record<string, string>> {
  if (files.length === 0) return {};
  const { data, error } = await bucket().createSignedUrls(files.map((file) => file.path), LINK_SECONDS);
  if (error) throw new Error('Could not open the files. Check your connection and try again.');
  const names = new Map(files.map((file) => [file.path, file.name]));
  const links: Record<string, string> = {};
  for (const { path, signedUrl } of data) {
    if (!path || !signedUrl) continue;
    const name = names.get(path) ?? 'File';
    // Its stored name is random. What a browser can show opens; the rest is saved under its real name.
    links[path] = opensInBrowser(name) ? signedUrl : `${signedUrl}&download=${encodeURIComponent(name)}`;
  }
  return links;
}

export async function removeFiles(paths: readonly string[]): Promise<void> {
  if (paths.length === 0) return;
  const { error } = await bucket().remove([...paths]);
  if (error) {
    console.error('Files not deleted:', error);
    throw new Error('Could not delete the files. Check your connection and try again.');
  }
}

/** The whole folder, not the list on screen, so an upload that broke off goes too. */
export async function deleteFilesOf(spaceId: string): Promise<void> {
  const { data, error } = await bucket().list(spaceId, { limit: 1000 });
  if (error) {
    if (isMissingBucket(error)) return;
    throw new Error('Could not delete the files. Check your connection and try again.');
  }
  await removeFiles(data.map((file) => `${spaceId}/${file.name}`));
}

/** Before the account goes: what this student uploaded anywhere, and what is in the spaces that end with them. */
export async function deleteMySpaceFiles(): Promise<void> {
  const { data, error } = await supabase.rpc('my_space_files');
  if (error) {
    if (isMissingBackend(error)) return;
    throw new Error(error.message);
  }
  await removeFiles((data ?? []) as string[]);
}

// src/domain/spaceFiles.ts
//
// What can be uploaded to a space. The bucket (migration 0031) refuses anything
// else on its own; this is so a student hears why, before waiting for an upload.

export const FILE_MAX_BYTES = 10 * 1024 * 1024;
export const FILE_NAME_MAX = 200;

/** Programs, archives and web pages are left out: those are what carries a virus. */
export const FILE_TYPES: Readonly<Record<string, string>> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  odt: 'application/vnd.oasis.opendocument.text',
  odp: 'application/vnd.oasis.opendocument.presentation',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  pages: 'application/vnd.apple.pages',
  key: 'application/vnd.apple.keynote',
  numbers: 'application/vnd.apple.numbers',
  rtf: 'application/rtf',
  txt: 'text/plain',
  csv: 'text/csv',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  heic: 'image/heic',
};

/** For the phone's own file chooser. */
export const FILE_ACCEPT = Object.keys(FILE_TYPES)
  .map((type) => `.${type}`)
  .join(',');

/** What a phone or browser shows by itself. The rest is downloaded under its own name. */
const SHOWN = new Set(['pdf', 'txt', 'jpg', 'jpeg', 'png', 'webp', 'gif']);

/** "Lab Report.PDF" is a "pdf". Empty without an ending. */
export function fileType(name: string): string {
  return /\.([^.\s/\\]+)$/.exec(name)?.[1].toLowerCase() ?? '';
}

export const opensInBrowser = (name: string) => SHOWN.has(fileType(name));

/** Why this file cannot be uploaded, or null when it can. */
export function fileProblem(file: { name: string; size: number }): string | null {
  if (!Object.hasOwn(FILE_TYPES, fileType(file.name))) return 'Choose a PDF, an Office file, a photo or plain text.';
  if (file.size === 0) return 'That file is empty.';
  if (file.size > FILE_MAX_BYTES) return `That file is ${fileSize(file.size)}. The most is 10 MB. For a bigger one, save a link to it.`;
  return null;
}

/** The name it is kept under: one line, no slashes, short enough, its ending intact. */
export function cleanFileName(name: string): string {
  const type = fileType(name);
  const base = name.slice(0, name.length - type.length - 1).replace(/[\u0000-\u001f\u007f-\u009f/\\]+/g, ' ').trim();
  return `${base.slice(0, FILE_NAME_MAX - type.length - 1) || 'File'}.${type}`;
}

/** A first guess at what to call it: the file's name without its ending. */
export function titleOfFile(name: string): string {
  return cleanFileName(name).replace(/\.[^.]+$/, '').replace(/_+/g, ' ').slice(0, 120).trim();
}

export function fileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  const mb = bytes / (1024 * 1024);
  return `${mb < 10 ? Math.round(mb * 10) / 10 : Math.round(mb)} MB`;
}

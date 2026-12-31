// src/domain/image.ts
import { READER_MAX_ENLARGE, READER_MAX_PIXELS } from './constants';

/**
 * A crop region in normalized 0–1 coordinates relative to the image's
 * natural (post-EXIF-orientation) size. { x: 0, y: 0, width: 1, height: 1 }
 * is the whole image.
 */
export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * The part of a screenshot the student kept, at the size the reader works best at.
 *
 * Small writing is enlarged, up to twice: on a laptop's screenshot the hours are
 * seven pixels tall, and the reader finds one in forty of them. Large pictures
 * are brought down to an area a phone reads in a few seconds.
 *
 * The crop and the resize are one drawImage, from the picture's own pixels, so
 * a crop always gains detail and nothing is softened twice.
 */
export async function prepareCanvas(file: File, crop: CropRect | undefined): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = await openPicture(url);
    // The cropper keeps the rect inside [0, 1] already. This is the last check
    // before it becomes pixels.
    const cx = crop ? clamp(crop.x, 0, 1) : 0;
    const cy = crop ? clamp(crop.y, 0, 1) : 0;
    const cw = crop ? clamp(crop.width, 0, 1 - cx) : 1;
    const ch = crop ? clamp(crop.height, 0, 1 - cy) : 1;

    const sx = Math.round(cx * img.naturalWidth);
    const sy = Math.round(cy * img.naturalHeight);
    const sWidth = Math.max(1, Math.round(cw * img.naturalWidth));
    const sHeight = Math.max(1, Math.round(ch * img.naturalHeight));

    const scale = Math.min(READER_MAX_ENLARGE, Math.sqrt(READER_MAX_PIXELS / (sWidth * sHeight)));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(sWidth * scale));
    canvas.height = Math.max(1, Math.round(sHeight * scale));

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas is unavailable on this device.');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The square a profile photo is stored at. Three times the largest it is drawn. */
export const AVATAR_EDGE = 512;
/** Aimed for, not promised: the bucket itself refuses anything over 200 kB. */
const AVATAR_BYTES = 150_000;
/** A phone photo is 2 to 12 MB. Past this, an older phone can run out of memory opening it. */
const AVATAR_SOURCE_BYTES = 30 * 1024 * 1024;

/** The largest square in the middle of a picture. */
export function centredSquare(width: number, height: number): { x: number; y: number; size: number } {
  const size = Math.min(width, height);
  return { x: Math.floor((width - size) / 2), y: Math.floor((height - size) / 2), size };
}

/** Lowers the quality until the file is small enough, and settles for the last try. */
export async function encodeUnder(
  limit: number,
  encode: (quality: number) => Promise<Blob | null>
): Promise<Blob | null> {
  let blob: Blob | null = null;
  for (const quality of [0.85, 0.7, 0.5, 0.35]) {
    blob = await encode(quality);
    if (!blob || blob.size <= limit) break;
  }
  return blob;
}

/**
 * Opens a picture the way the page itself would. An <img> rather than
 * createImageBitmap: some Safari versions reject that call's options, and an
 * <img> turns a sideways photo upright without being asked.
 */
function openPicture(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('not a picture'));
    img.src = url;
  });
}

/**
 * Turns whatever the student picked into a profile photo: a centred square
 * JPEG. Drawing it afresh is also what strips the location and everything else
 * a camera writes into a photo, so none of it leaves the phone.
 *
 * `background` goes behind the see-through parts of a cut-out, which a JPEG
 * would otherwise turn black. Every error thrown here is written to be shown.
 */
export async function prepareAvatar(file: File, background: string): Promise<Blob> {
  if (file.size > AVATAR_SOURCE_BYTES) throw new Error('That picture is too big. Pick one under 30 MB.');

  const url = URL.createObjectURL(file);
  try {
    const img = await openPicture(url);
    const { x, y, size } = centredSquare(img.naturalWidth, img.naturalHeight);
    // Never enlarged: a tiny picture stays tiny and the browser scales it.
    const edge = Math.min(size, AVATAR_EDGE);
    if (edge < 1) throw new Error('no size');

    const canvas = document.createElement('canvas');
    canvas.width = edge;
    canvas.height = edge;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no canvas');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, x, y, size, size, 0, 0, edge, edge);

    // A picture too large for the phone draws nothing and reports no error.
    // Better to say so than to store a blank face.
    const { data } = ctx.getImageData(0, 0, edge, edge);
    if (!data.some((value, i) => i % 4 === 3 && value > 0)) throw new Error('drew nothing');

    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, edge, edge);

    const blob = await encodeUnder(
      AVATAR_BYTES,
      (quality) => new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
    );
    if (!blob) throw new Error('no blob');
    return blob;
  } catch {
    throw new Error(
      /hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name)
        ? 'This browser can’t open HEIC photos. Pick a JPEG or PNG instead.'
        : 'That file isn’t a picture we can open. Try another one.'
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

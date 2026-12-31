// src/domain/ocrSchedule.ts
//
// Reads a screenshot of a schedule on the phone itself. The picture goes
// nowhere: not to our server, and not to anyone else's. The reader's own files
// come from this site too (readerFiles in vite.config.ts).
//
// The words are read twice. The first time finds the days and the hours. Then
// the boxes are measured (scheduleReader.ts), cut out, and read again one under
// the other: side by side, a word at the edge of one day runs into the next.

import Tesseract from 'tesseract.js';
import type { ExtractedClass } from './types';
import { blackOnWhite, classesOfWeek, findWeek, looseWriting, readList, type Block, type Picture, type Problem, type Word } from './scheduleReader';

export { mergeAcrossDays } from './mergeDays';

export interface OcrResult {
  classes: ExtractedClass[];
  warnings: string[];
  /** Why there are no classes, when there are none. */
  problem: Problem | null;
}

function collectWords(page: Tesseract.Page): Word[] {
  return (page.blocks ?? []).flatMap((block) =>
    block.paragraphs.flatMap((paragraph) =>
      paragraph.lines.flatMap((line) => line.words.map(({ text, bbox }) => ({ text, x0: bbox.x0, y0: bbox.y0, x1: bbox.x1, y1: bbox.y1 })))
    )
  );
}

function context(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas is unavailable on this device.');
  return ctx;
}

function canvasOf(picture: Picture): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = picture.width;
  canvas.height = picture.height;
  const image = new ImageData(picture.width, picture.height);
  image.data.set(picture.data);
  context(canvas).putImageData(image, 0, 0);
  return canvas;
}

/** White around every box, so the words of one are never read as part of the next. */
const MARGIN = 28;

/**
 * Every box under the last, without the empty part above and below its writing.
 * `flat` is the picture in black on white. `places` says where each box ended up.
 */
export function boxSheet(blocks: Block[], flat: Picture): { sheet: Picture; places: { top: number; bottom: number }[] } {
  const cuts = blocks.map((block) => {
    // The edge of a box is a line or a round corner, never writing.
    const [left, right, top, bottom] = [block.left + 2, block.right - 2, block.top + 2, block.bottom - 2];
    const corner = Math.round((right - left) * 0.07);
    let first = bottom;
    let last = top;
    for (let y = top; y < bottom; y += 1) {
      for (let x = left + corner; x < right - corner; x += 1) {
        if (flat.data[(y * flat.width + x) * 4] > 180) continue;
        first = Math.min(first, y);
        last = y + 1;
        break;
      }
    }
    return { left, width: right - left, top: first, rows: Math.max(0, last - first) };
  });

  const width = Math.max(1, ...cuts.map((c) => c.width)) + MARGIN * 2;
  const height = cuts.reduce((sum, c) => sum + c.rows + MARGIN, MARGIN);
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  const places: { top: number; bottom: number }[] = [];
  let top = MARGIN;
  for (const cut of cuts) {
    for (let y = 0; y < cut.rows; y += 1) {
      const from = ((cut.top + y) * flat.width + cut.left) * 4;
      data.set(flat.data.subarray(from, from + cut.width * 4), ((top + y) * width + MARGIN) * 4);
    }
    places.push({ top: top - MARGIN / 2, bottom: top + cut.rows + MARGIN / 2 });
    top += cut.rows + MARGIN;
  }
  return { sheet: { data, width, height }, places };
}

export async function extractScheduleByOcr(canvas: HTMLCanvasElement, onProgress?: (status: string, progress: number) => void): Promise<OcrResult> {
  // Runs in its own worker, so these callbacks land on an otherwise idle main
  // thread and the bar keeps moving. Both readings report from zero, so each
  // gets its half.
  let half = 0;
  const worker = await Tesseract.createWorker('eng', Tesseract.OEM.LSTM_ONLY, {
    workerPath: '/reader/worker.min.js',
    corePath: '/reader',
    langPath: '/reader',
    workerBlobURL: false,
    logger: (message) => onProgress?.(message.status, /recogniz/i.test(message.status) ? half + message.progress / 2 : message.progress),
  });
  try {
    const picture: Picture = context(canvas).getImageData(0, 0, canvas.width, canvas.height);
    const flat = blackOnWhite(picture);
    const words = collectWords((await worker.recognize(canvasOf(flat), {}, { blocks: true })).data);
    const week = findWeek(words, picture);

    if (!('problem' in week)) {
      half = 0.5;
      const blocks = [...week.blocks, ...looseWriting(week, words)];
      const { sheet, places } = boxSheet(blocks, flat);
      const inBoxes = blocks.length > 0 ? collectWords((await worker.recognize(canvasOf(sheet), {}, { blocks: true })).data) : [];
      const wordsOf = (block: Block) => {
        const { top, bottom } = places[blocks.indexOf(block)];
        return inBoxes.filter((w) => (w.y0 + w.y1) / 2 > top && (w.y0 + w.y1) / 2 < bottom);
      };
      const read = classesOfWeek(blocks, wordsOf, words);
      if (read.classes.length > 0) return { ...read, problem: null };
    }

    const list = readList(words);
    if (list.classes.length > 0) return { ...list, problem: null };
    return { classes: [], warnings: [], problem: 'problem' in week ? week.problem : 'classes' };
  } finally {
    await worker.terminate();
  }
}

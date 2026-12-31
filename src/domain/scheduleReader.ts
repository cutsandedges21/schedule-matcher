// src/domain/scheduleReader.ts
//
// Makes classes out of a screenshot, given its pixels and the words read in it.
// Everything here is arithmetic on the phone: no network, no language model.
// ocrSchedule.ts does the reading of the words around it.
//
// Two shapes of schedule are known:
//
//   A week   Days across, hours down, a box per class. Omnivox's own page, and
//            most calendar apps. A time is never guessed from how a box looks:
//            the printed hours say how many minutes a pixel is, the box's edges
//            are found in its colour, and the time follows from the two.
//   A list   Lines of text that say the day and the time themselves. Omnivox's
//            short version, and apps that show one day after another.
//
// Nothing is made up. What cannot be placed becomes a warning, and a picture
// that is neither shape says what was missing from it (`problem`).

import type { ExtractedClass } from './types';

export interface Word {
  text: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Picture {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

type Rgb = [number, number, number];

/** Two colours nobody would call different, with room for a compressed picture. */
const SAME = 8;

/** What was missing, for the page to say so. */
export type Problem = 'words' | 'days' | 'hours' | 'classes';

/** One box of the week, before its words are read. */
export interface Block {
  day: number;
  startMinute: number;
  endMinute: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  fill: Rgb;
  /** Writing without a box around it. Its end is not known. */
  loose?: true;
  /** Not on a half hour like the rest of a college's classes, so good to about five minutes. */
  rough?: true;
}

export interface Week {
  blocks: Block[];
  columns: { day: number; left: number; right: number }[];
  minuteAt: (y: number) => number;
  top: number;
  bottom: number;
}

export interface Reading {
  classes: ExtractedClass[];
  warnings: string[];
}

const middleX = (w: Word) => (w.x0 + w.x1) / 2;
const middleY = (w: Word) => (w.y0 + w.y1) / 2;
const tall = (w: Word) => w.y1 - w.y0;

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

// ---------------------------------------------------------------------------
// Black writing on white, whatever the colours were
// ---------------------------------------------------------------------------

/** One colour for longer than any letter is tall or wide: paper, a box, or a line of the table. */
const LONG = 48;

/**
 * The picture with only its writing left, in black on white. The word reader
 * wants that: it takes a coloured box for a photo and skips it, and lines of a
 * table for letters.
 *
 * Long stretches of one colour are the paper. What is left between them is
 * writing, as dark as it is different from the paper next to it, so light
 * letters on a dark page come out the same as dark letters on a light one.
 */
export function blackOnWhite({ data, width, height }: Picture): Picture {
  const far = (a: number, b: number) => Math.max(Math.abs(data[a] - data[b]), Math.abs(data[a + 1] - data[b + 1]), Math.abs(data[a + 2] - data[b + 2]));
  const paper = new Uint8Array(width * height);
  const mark = (first: number, step: number, length: number) => {
    let start = 0;
    for (let i = 1; i <= length; i += 1) {
      if (i < length && far((first + i * step) * 4, (first + start * step) * 4) <= SAME) continue;
      if (i - start >= LONG) for (let k = start; k < i; k += 1) paper[first + k * step] = 1;
      start = i;
    }
  };
  for (let y = 0; y < height; y += 1) mark(y * width, 1, width);
  for (let x = 0; x < width; x += 1) mark(x, width, height);

  const out = new Uint8ClampedArray(data.length).fill(255);
  const before = new Int32Array(width);
  for (let y = 0; y < height; y += 1) {
    let near = -1;
    for (let x = 0; x < width; x += 1) before[x] = near = paper[y * width + x] ? x : near;
    near = -1;
    for (let x = width - 1; x >= 0; x -= 1) {
      if (paper[y * width + x]) {
        near = x;
        continue;
      }
      const left = before[x];
      const beside = left >= 0 && (near < 0 || x - left <= near - x) ? left : near;
      if (beside < 0) continue;
      const i = (y * width + x) * 4;
      // A little darker than it was: grey or green writing is still writing.
      out[i] = out[i + 1] = out[i + 2] = 255 - far(i, (y * width + beside) * 4) * 1.5;
    }
  }
  return { data: out, width, height };
}

// ---------------------------------------------------------------------------
// Days and times, as they are written
// ---------------------------------------------------------------------------

const DAY_WORDS: string[][] = [
  ['monday', 'lundi', 'mon', 'lun'],
  ['tuesday', 'mardi', 'tue', 'tues', 'mar'],
  ['wednesday', 'mercredi', 'wed', 'mer'],
  ['thursday', 'jeudi', 'thu', 'thur', 'thurs', 'jeu'],
  ['friday', 'vendredi', 'fri', 'ven'],
  ['saturday', 'samedi', 'sat', 'sam'],
  ['sunday', 'dimanche', 'sun', 'dim'],
];

/** One letter read wrong, left out or added. Only asked about whole day names. */
function oneLetterOff(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i += 1;
  let j = 0;
  while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j += 1;
  return Math.max(a.length, b.length) - i - j <= 1;
}

/** 1 for Monday to 7 for Sunday, in English or French, whole or short. */
export function dayOf(text: string): number | null {
  const word = text.normalize('NFD').replace(/[^A-Za-z]/g, '').toLowerCase();
  if (word.length < 3 || /\d/.test(text)) return null;
  const exact = DAY_WORDS.findIndex((names) => names.includes(word));
  if (exact >= 0) return exact + 1;
  if (word.length < 5) return null;
  const near = DAY_WORDS.findIndex((names) => names.slice(0, 2).some((name) => oneLetterOff(name, word)));
  return near >= 0 ? near + 1 : null;
}

const TIME = String.raw`(\d{1,2})(?:\s?[:.hH]\s?(\d{2})|\s?[hH](?!\w))?\s?(?:([ap])\.?\s?m\b\.?)?`;
const RANGE = new RegExp(String.raw`(?<![\d:.-])${TIME}\s*(?:-|–|—|~|to|à|a)\s*${TIME}(?![\d:-])`, 'i');

interface Clock {
  minutes: number;
  /** Said to be morning or afternoon, or past noon already: not to be moved by half a day. */
  sure: boolean;
}

function clock(hour: string, minute: string | undefined, half: string | undefined): Clock | null {
  let h = Number(hour);
  const m = Number(minute ?? 0);
  if (h > 24 || m > 59) return null;
  if (half) {
    if (h > 12) return null;
    h = (h % 12) + (half.toLowerCase() === 'p' ? 12 : 0);
  }
  return { minutes: h * 60 + m, sure: Boolean(half) || h > 12 };
}

/** "8:00", "8 AM", "08h00" or "8 h", and nothing else around it. A bare number is not a time. */
function timeLabel(text: string): Clock | null {
  if (/^(noon|midi)$/i.test(text.trim())) return { minutes: 720, sure: true };
  const match = new RegExp(`^${TIME}$`, 'i').exec(text.trim());
  if (!match || !/[:.h]|[ap]\.?\s?m/i.test(text)) return null;
  return clock(match[1], match[2], match[3]);
}

/**
 * "10:30 - 12:00" anywhere in a text. Both ends need their minutes or their
 * half of the day, or "sections 1 to 3" would be a class at night.
 */
export function timeRange(text: string): { start: number; end: number; sure: boolean; said: string } | null {
  const match = RANGE.exec(text);
  if (!match) return null;
  const [said, h1, m1, a1, h2, m2, a2] = match;
  if (!(m1 || a1 || /\dh/i.test(said)) || !(m2 || a2 || /h\W*$/i.test(said))) return null;
  const end = clock(h2, m2, a2);
  // "1:00 - 2:30 PM" says it once for both.
  const start = clock(h1, m1, a1 ?? (a2 && Number(h1) <= 12 ? a2 : undefined));
  if (!start || !end) return null;
  let from = start.minutes;
  // "11:00 - 1:00 PM" starts in the morning.
  if (!a1 && a2 && from >= end.minutes) from -= 720;
  let to = end.minutes;
  // "11:00 - 1:00" on a twelve-hour clock ends after noon.
  if (!a2 && to <= from && to + 720 > from) to += 720;
  if (from < 0 || to <= from || to > 1440 || to - from > 720) return null;
  return { start: from, end: to, sure: Boolean(a1 || a2) || to > 780, said };
}

// ---------------------------------------------------------------------------
// The words of one class
// ---------------------------------------------------------------------------

const CODE = /(?<![\dA-Z])([\dOIlSB]{3})\s?[-–—.~]\s?([A-Z0-9]{3})\s?[-–—.~]\s?([A-Z0-9]{2})(?![A-Z0-9])/;
const SECTION = /\b(?:sec(?:tion)?|gr(?:oupe?|p)?)\b\s?[.:,]?\s*(\d{1,6})\b/i;
/** Vanier's D-210 and Dawson's 4C.12. */
const ROOM = /(?<![\w.-])([A-Z]{1,2}\s?[-–—]\s?\d{2,4}[A-Z]?|[A-Z]{1,2}\d{3,4}|\d[A-Z][.-]\d{1,3}[A-Z]?)(?![\w-])/;
const NAMED_ROOM = /\b(?:[Cc]lassroom|[Rr]oom|[Ll]ocal|[Ss]alle)\b\s*[:.]?\s*([A-Z0-9][A-Z0-9.-]{1,8})(?![\w])/;
/** How a class is given, or what kind it is. Never a person, never a name of a class. */
const KIND =
  /^(?:in[- ]?person|classroom|class|online|on[- ]?line|hybrid|distance|remote|theory|lab(?:oratory)?|theorie|laboratoire|stage|en ligne|en classe|presentiel|a distance|virtual|zoom|teams)$/i;
const BREAK = /^(?:lunch|break|pause|diner|dinner|activity period|universal break|free|libre|common hour)\b/i;
const TEACHER = /(?:prof(?:esseure?|essor)?|teacher|instructor|enseignante?)\b\s?[.:]*\s*(.+?)(?=\s+(?:du|from|de)\s+\d|\s*$)/i;

const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Specks and borders come out of the reader as marks at either end of a line. */
const tidy = (text: string) =>
  text
    .replace(/\s+/g, ' ')
    .replace(/^[^\p{L}\p{N}("]+|[^\p{L}\p{N})."!?]+$/gu, '')
    .replace(/^[|Il\]](?=\s\p{Lu})\s/u, '')
    .trim();

function codeIn(text: string): string | null {
  const match = CODE.exec(text);
  if (!match) return null;
  // The first part is always a number, whatever the letters look like.
  const number = match[1].replace(/O/g, '0').replace(/[Il]/g, '1').replace(/S/g, '5').replace(/B/g, '8');
  return `${number}-${match[2]}-${match[3]}`;
}

function roomIn(line: string): string | null {
  // "9:00 AM - 11:00 AM" has the shape of a room in it.
  const text = line.replace(RANGE, ' ').replace(CODE, ' ');
  const bare = ROOM.exec(text)?.[1];
  if (bare) return bare.replace(/\s/g, '').replace(/[–—]/g, '-');
  const named = NAMED_ROOM.exec(text)?.[1];
  return named && /\d|^[A-Z]{2,6}$/.test(named) ? named : null;
}

const looksLikeAPerson = (line: string) =>
  /^\p{L}[\p{L}'’.-]*(?:[\s,]+\p{L}[\p{L}'’.-]*)+$/u.test(line) && !KIND.test(plain(line));

type Said = Pick<ExtractedClass, 'name' | 'courseCode' | 'section' | 'room' | 'instructor'> & { times: ReturnType<typeof timeRange> };

/** What the lines of one box or one entry say about the class. */
export function describe(raw: string[]): Said | null {
  const lines = raw.map(tidy).filter((line) => /[\p{L}\p{N}]{2}/u.test(line));
  const all = lines.join(' ');
  // A range can break over two lines in a narrow box, and tidying takes the
  // dash off the end of the first.
  const times = timeRange(raw.join(' '));
  const isTimes = (line: string) => Boolean(timeRange(line)) || (times !== null && /^[\d:.hH\s–—-]+$/.test(line)) || timeLabel(line.replace(/\W+$/, '')) !== null;
  const codeAt = lines.findIndex((line) => codeIn(line));
  const teacher = lines.map((line) => TEACHER.exec(line)?.[1]).find(Boolean);

  const isName = (line: string, i: number) =>
    i !== codeAt && !isTimes(line) && !KIND.test(plain(line)) && !SECTION.test(line) && !(roomIn(line) && (NAMED_ROOM.test(line) || line.replace(ROOM, '').trim().length < 3)) && !(teacher && TEACHER.test(line));
  const before = codeAt > 0 ? lines.slice(0, codeAt).filter((line, i) => isName(line, i)) : [];
  let name = before.join(' ');
  let nameEnd = codeAt;
  if (!name) {
    // No code, or the code comes first: the first lines that are none of the rest.
    const start = lines.findIndex((line, i) => isName(line, i));
    if (start < 0) {
      if (codeAt < 0) return null;
      name = codeIn(lines[codeAt])!;
    } else {
      let end = start;
      if (codeAt < 0) while (end + 1 < lines.length && isName(lines[end + 1], end + 1)) end += 1;
      name = lines.slice(start, end + 1).join(' ');
      nameEnd = Math.max(end, codeAt);
    }
  }
  if (codeAt < 0 && BREAK.test(plain(name))) return null;

  // Without a code there is nothing to tell a teacher from a name that runs on.
  const instructor =
    teacher ?? (codeAt < 0 ? undefined : lines.find((line, i) => i > nameEnd && isName(line, i) && looksLikeAPerson(line.replace(ROOM, '').trim())));
  const room = lines.map((line, i) => (i === codeAt && !NAMED_ROOM.test(line) ? null : roomIn(line))).find(Boolean);
  return {
    name: tidy(name).slice(0, 120),
    courseCode: codeAt >= 0 ? codeIn(lines[codeAt]) : null,
    section: SECTION.exec(all)?.[1]?.slice(0, 20) ?? null,
    room: room?.slice(0, 60) ?? null,
    instructor: instructor ? tidy(instructor.replace(ROOM, '')).slice(0, 120) || null : null,
    times,
  };
}

/** Words into lines, top to bottom, with where each one is. */
export function toLines(words: Word[]): { text: string; x0: number; y0: number; y1: number }[] {
  const lines: Word[][] = [];
  for (const word of [...words].sort((a, b) => middleY(a) - middleY(b))) {
    const line = lines.at(-1);
    const middle = line ? line.reduce((sum, w) => sum + middleY(w), 0) / line.length : 0;
    if (line && Math.abs(middleY(word) - middle) < Math.max(tall(word), tall(line[0])) * 0.55) line.push(word);
    else lines.push([word]);
  }
  return lines.map((line) => {
    line.sort((a, b) => a.x0 - b.x0);
    return {
      text: line.map((w) => w.text).join(' ').replace(/\s+/g, ' ').trim(),
      x0: line[0].x0,
      y0: Math.min(...line.map((w) => w.y0)),
      y1: Math.max(...line.map((w) => w.y1)),
    };
  });
}

// ---------------------------------------------------------------------------
// The week: where the days and the hours are
// ---------------------------------------------------------------------------

/** Where a day comes from left to right. A Sunday can be first or last. */
interface Header {
  at: (place: number) => number;
  spacing: number;
  seen: number[];
  bottom: number;
  sundayFirst: boolean;
}

/** At least three names of days on one line, evenly spaced. One the reader missed is worked out from the others. */
function findHeader(words: Word[]): Header | null {
  const named = words.flatMap((word) => {
    const day = dayOf(word.text);
    return day ? [{ word, day }] : [];
  });
  let best: { word: Word; day: number }[] = [];
  for (const { word } of named) {
    const row = new Map<number, { word: Word; day: number }>();
    for (const other of named) {
      if (Math.abs(middleY(other.word) - middleY(word)) < tall(word) && !row.has(other.day)) row.set(other.day, other);
    }
    if (row.size > best.length) best = [...row.values()];
  }
  best.sort((a, b) => middleX(a.word) - middleX(b.word));
  if (best.length < 3) return null;

  const sundayFirst = best[0].day === 7;
  const places = best.map(({ word, day }) => ({ place: sundayFirst && day === 7 ? 0 : day, x: middleX(word) }));
  const steps: number[] = [];
  for (let i = 0; i < places.length; i += 1) {
    for (let j = i + 1; j < places.length; j += 1) steps.push((places[j].x - places[i].x) / (places[j].place - places[i].place));
  }
  const spacing = median(steps);
  if (!(spacing > 20)) return null;
  const zero = median(places.map(({ place, x }) => x - place * spacing));
  const straight = places.filter(({ place, x }) => Math.abs(zero + place * spacing - x) < spacing * 0.3);
  if (straight.length < 3) return null;
  return {
    at: (place) => zero + place * spacing,
    spacing,
    seen: straight.map(({ place }) => place),
    // Not the lowest of them: the reader now and then takes in a bit of the row below.
    bottom: median(best.map(({ word }) => word.y1)),
    sundayFirst,
  };
}

interface Hours {
  /** The minute of the day at this height of the picture. */
  minuteAt: (y: number) => number;
  /** Minutes to a pixel, over the whole week. */
  slope: number;
  right: number;
  /** The first and the last printed hour, and where they are. */
  first: number;
  from: number;
  to: number;
  /** Pixels from one printed hour to the next. */
  step: number;
}

/**
 * The line through the printed hours. The reader drops a digit now and then,
 * "10:00" into "0:00", and a twelve-hour clock starts over at one, so every pair
 * of labels proposes a line and the one most labels agree with wins. Averaging
 * them all instead put every class 20% off.
 */
function findHours(words: Word[], header: Header): Hours | null {
  const edge = header.at(Math.min(...header.seen)) - header.spacing * 0.5;
  const near = words.filter((w) => w.y0 > header.bottom && w.x0 < edge && middleX(w) < edge);
  const labels: { y: number; x1: number; times: number[] }[] = [];
  for (const word of near) {
    // "8" and "AM" are two words, and so can "8" and "h" be.
    const next = near.find((w) => w !== word && w.x0 >= word.x1 - 2 && w.x0 - word.x1 < tall(word) * 1.5 && Math.abs(middleY(w) - middleY(word)) < tall(word) * 0.5);
    const said = (next && timeLabel(`${word.text} ${next.text}`)) ?? timeLabel(word.text);
    if (!said || said.minutes > 1440) continue;
    const x1 = next && !timeLabel(word.text) ? next.x1 : word.x1;
    labels.push({ y: middleY(word), x1, times: said.sure ? [said.minutes] : [said.minutes, said.minutes + 720] });
  }

  let best: { slope: number; intercept: number; on: { y: number; minutes: number; x1: number }[]; off: number } | null = null;
  for (let i = 0; i < labels.length; i += 1) {
    for (let j = 0; j < labels.length; j += 1) {
      const down = labels[j].y - labels[i].y;
      if (down < 12) continue;
      for (const from of labels[i].times) {
        for (const to of labels[j].times) {
          const slope = (to - from) / down;
          if (!(slope > 0.05 && slope < 5)) continue;
          const intercept = from - slope * labels[i].y;
          const on: { y: number; minutes: number; x1: number }[] = [];
          let off = 0;
          for (const label of labels) {
            const minutes = label.times.find((t) => Math.abs(t - (slope * label.y + intercept)) <= 10);
            if (minutes === undefined) continue;
            on.push({ y: label.y, minutes, x1: label.x1 });
            off += Math.abs(minutes - (slope * label.y + intercept));
          }
          if (!best || on.length > best.on.length || (on.length === best.on.length && off < best.off - 0.01)) best = { slope, intercept, on, off };
        }
      }
    }
  }
  if (!best || new Set(best.on.map((l) => l.minutes)).size < 3) return null;

  // A row of a table is as tall as what is in it, so the hours drift off one
  // straight line. A label also counts when it fits the nearest one that does.
  const { slope } = best;
  const on = [...best.on];
  for (let grew = true; grew; ) {
    grew = false;
    for (const label of labels) {
      if (on.some((l) => l.y === label.y)) continue;
      const nearest = on.reduce((a, b) => (Math.abs(b.y - label.y) < Math.abs(a.y - label.y) ? b : a));
      const minutes = label.times.find((t) => Math.abs(t - nearest.minutes - slope * (label.y - nearest.y)) <= 14);
      if (minutes === undefined || (minutes - nearest.minutes) * (label.y - nearest.y) < 0) continue;
      on.push({ y: label.y, minutes, x1: label.x1 });
      grew = true;
    }
  }

  // The line through the labels around a place, the nearest counting most.
  // Omnivox prints each hour twice, just above and just below its line, and one
  // of the two is missed now and then, so no label is trusted on its own.
  on.sort((a, b) => a.y - b.y);
  const minuteAt = (y: number) => {
    const reach = Math.max(150 / slope, ([...on].map((l) => Math.abs(l.y - y)).sort((a, b) => a - b)[Math.min(5, on.length - 1)] ?? 0) * 1.3);
    const near = on.map((l) => ({ ...l, w: Math.max(0, 1 - (Math.abs(l.y - y) / reach) ** 3) ** 3 }));
    const total = near.reduce((sum, l) => sum + l.w, 0);
    const my = near.reduce((sum, l) => sum + l.w * l.y, 0) / total;
    const mm = near.reduce((sum, l) => sum + l.w * l.minutes, 0) / total;
    const spread = near.reduce((sum, l) => sum + l.w * (l.y - my) ** 2, 0);
    const here = near.reduce((sum, l) => sum + l.w * (l.y - my) * (l.minutes - mm), 0) / spread;
    // Too few labels to say how fast time goes here: as fast as everywhere else.
    return mm + (Math.abs(here / slope - 1) < 0.5 ? here : slope) * (y - my);
  };
  const minutes = [...new Set(on.map((l) => l.minutes))].sort((a, b) => a - b);
  return {
    minuteAt,
    slope,
    right: Math.max(...on.map((l) => l.x1)),
    first: minutes[0],
    from: on[0].y,
    to: on[on.length - 1].y,
    step: median(minutes.slice(1).map((t, i) => t - minutes[i])) / slope,
  };
}

// ---------------------------------------------------------------------------
// The week: where the classes are
// ---------------------------------------------------------------------------

/** The pause between two class boxes is at least this long in no school. */
const SHORTEST_CLASS = 20;

const apart = (a: Rgb, b: Rgb) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));

function colourAt({ data, width }: Picture, x: number, y: number): Rgb {
  const i = (y * width + x) * 4;
  return [data[i], data[i + 1], data[i + 2]];
}

/** The colour most of these share, and how many do. */
function commonest(colours: Rgb[]): { colour: Rgb; share: number } {
  const counts = new Map<number, { n: number; colour: Rgb }>();
  for (const colour of colours) {
    const key = ((colour[0] >> 3) << 10) | ((colour[1] >> 3) << 5) | (colour[2] >> 3);
    const seen = counts.get(key);
    if (seen) seen.n += 1;
    else counts.set(key, { n: 1, colour });
  }
  let top = { n: 0, colour: [255, 255, 255] as Rgb };
  for (const entry of counts.values()) if (entry.n > top.n) top = entry;
  // Counted again by closeness: a colour on the edge of two groups is still one colour.
  return { colour: top.colour, share: colours.filter((c) => apart(c, top.colour) <= SAME).length / Math.max(1, colours.length) };
}

function rowColours(picture: Picture, left: number, right: number, y: number): Rgb[] {
  const step = Math.max(1, Math.floor((right - left) / 48));
  const row: Rgb[] = [];
  for (let x = left; x <= right; x += step) row.push(colourAt(picture, x, y));
  return row;
}

/**
 * The colours of an empty slot. Omnivox paints those grey and a class white; a
 * calendar does the reverse, or everything on black. What they have in common
 * is that nothing is written in an empty slot. So the week is cut into half
 * hours, and a colour that hardly ever has writing on it is an empty one.
 */
function emptyColours(picture: Picture, week: Pick<Week, 'columns' | 'top' | 'bottom'>, halfHour: number): Rgb[] {
  const groups: { colour: Rgb; tiles: number; written: number }[] = [];
  for (const { left, right } of week.columns) {
    for (let top = week.top; top + halfHour <= week.bottom; top += halfHour) {
      const rows: Rgb[][] = [];
      const inset = Math.max(2, halfHour * 0.15);
      for (let y = Math.ceil(top + inset); y <= top + halfHour - inset; y += Math.max(1, Math.floor(halfHour / 14))) rows.push(rowColours(picture, left, right, y));
      const { colour } = commonest(rows.flat());
      // Something written crosses a part of a row. A line of the table crosses all of it.
      const written = rows.filter((row) => {
        const other = row.filter((c) => apart(c, colour) > 40).length / row.length;
        return other > 0.04 && other < 0.9;
      }).length;
      let group = groups.find((g) => apart(g.colour, colour) <= SAME);
      if (!group) groups.push((group = { colour, tiles: 0, written: 0 }));
      group.tiles += 1;
      if (written >= 2) group.written += 1;
    }
  }
  if (groups.length < 2) return [];
  const bare = groups.filter((g) => g.written / g.tiles <= 0.3).sort((a, b) => b.tiles - a.tiles);
  // The first is the week itself. Another is a day marked as today: hours of it,
  // with nothing written. Less than that is a class whose name is further up.
  return bare.filter((g, i) => i === 0 || (g.written === 0 && g.tiles >= 8)).map((g) => g.colour);
}

/** A line between two classes is at least this different from the classes. */
const LINE = 12;

/** One colour from side to side, pixel by pixel. A row of small writing can look like that from a few samples. */
function isLine(picture: Picture, left: number, right: number, y: number, colour: Rgb): boolean {
  let same = 0;
  for (let x = left; x <= right; x += 1) if (apart(colourAt(picture, x, y), colour) <= SAME) same += 1;
  return same / (right - left + 1) >= 0.97;
}

/** Where a column is filled, cut wherever the colour changes or a line crosses it. */
function boxesIn(picture: Picture, { left, right }: { left: number; right: number }, top: number, bottom: number, empty: Rgb[], shortest: number): { top: number; bottom: number; fill: Rgb }[] {
  const boxes: { top: number; bottom: number; fill: Rgb }[] = [];

  /** Cuts one filled stretch of the column. `plain` are its rows of a single colour: the rest is writing. */
  const cut = (from: number, to: number, plain: { y: number; colour: Rgb }[]) => {
    // Three rows alike are the box. One or two are a line, or the blur beside it.
    const fills: { y0: number; y1: number; colour: Rgb }[] = [];
    let same: { y0: number; y1: number; colour: Rgb } | null = null;
    for (const { y, colour } of plain) {
      if (same && y === same.y1 + 1 && apart(colour, same.colour) <= SAME) same.y1 = y;
      else same = { y0: y, y1: y, colour };
      if (same.y1 - same.y0 === 2) fills.push(same);
    }
    let start = from;
    let fill: Rgb | null = null;
    let last = from;
    const close = (end: number) => {
      if (fill && end - start >= shortest) boxes.push({ top: start, bottom: end, fill });
      start = end;
    };
    for (const next of fills) {
      if (fill) {
        const before: Rgb = fill;
        const crossing = plain.find(({ y, colour }) => y > last && y < next.y0 && apart(colour, before) > LINE && isLine(picture, left, right, y, colour));
        if (apart(next.colour, before) > LINE) {
          close(next.y0);
          fill = next.colour;
        } else if (crossing) close(crossing.y);
      } else fill = next.colour;
      last = next.y1;
    }
    close(to);
  };

  let start = top;
  let plain: { y: number; colour: Rgb }[] = [];
  let bare = 0;
  for (let y = top; y <= bottom; y += 1) {
    const row = rowColours(picture, left, right, y);
    const { colour, share } = commonest(row);
    if (share >= 0.95) plain.push({ y, colour });
    bare = row.filter((c) => empty.some((e) => apart(c, e) <= SAME)).length / row.length >= 0.5 ? bare + 1 : 0;
    // The last faint row of black letters on white is the grey of an empty slot. Three rows of it are a slot.
    if (bare < 3) continue;
    const end = y - 2;
    if (end - start >= shortest) cut(start, end, plain.filter((p) => p.y < end));
    start = y + 1;
    plain = [];
  }
  if (bottom + 1 - start >= shortest) cut(start, bottom + 1, plain);
  return boxes;
}

const isWrittenIn = (picture: Picture, left: number, right: number, box: { top: number; bottom: number; fill: Rgb }) => {
  let rows = 0;
  for (let y = Math.round(box.top) + 2; y < box.bottom - 2; y += 2) {
    const other = rowColours(picture, left, right, y).filter((c) => apart(c, box.fill) > 40).length / 48;
    if (other > 0.03 && other < 0.9) rows += 1;
  }
  return rows >= 3;
};

/**
 * Finds the week and its boxes. A box's edges are where its colour starts and
 * stops, so this never depends on the words in it having been read.
 */
export function findWeek(words: Word[], picture: Picture): Week | { problem: Problem } {
  if (words.length < 5) return { problem: 'words' };
  const header = findHeader(words);
  if (!header) return { problem: 'days' };
  const hours = findHours(words, header);
  if (!hours) return { problem: 'hours' };

  const { slope } = hours;
  const columns: Week['columns'] = [];
  for (let place = header.sundayFirst ? 0 : 1; place <= 7; place += 1) {
    const from = header.at(place) - header.spacing / 2;
    const to = header.at(place) + header.spacing / 2;
    const between = place >= Math.min(...header.seen) && place <= Math.max(...header.seen);
    // A school day the reader missed at either end, if there is room for one.
    const missed = place >= 1 && place <= 5 && from >= hours.right - header.spacing * 0.1 && to <= picture.width + header.spacing * 0.1;
    if (!between && !missed) continue;
    const inset = header.spacing * 0.07;
    columns.push({ day: place === 0 ? 7 : place, left: Math.max(0, Math.round(from + inset)), right: Math.min(picture.width - 1, Math.round(to - inset)) });
  }

  const halfHour = 30 / slope;
  const top = Math.max(0, Math.round(header.bottom + 2));
  const bottom = Math.min(picture.height - 1, Math.round(hours.to + Math.max(hours.step, halfHour)));
  const inside = { columns, top: Math.max(top, Math.round(hours.from)), bottom: Math.min(bottom, Math.round(hours.to)) };
  const empty = emptyColours(picture, inside, halfHour);

  const found: Omit<Block, 'startMinute' | 'endMinute'>[] = [];
  for (const column of columns) {
    // With no colour for an empty slot, every slot is a box, and the ones with nothing in them drop out below.
    for (const box of boxesIn(picture, column, top, bottom, empty, SHORTEST_CLASS / slope)) {
      if (!isWrittenIn(picture, column.left, column.right, box)) continue;
      // The dates under the days, or a row of whole-day events. The first hour
      // itself can be one the reader missed, so a class may start above it.
      const from = hours.minuteAt(box.top);
      if (from < hours.first - 130 || (from < hours.first - 20 && from < 400)) continue;
      found.push({ day: column.day, ...box, ...widthOf(picture, column, box) });
    }
  }

  const { minuteAt, snap, rough } = onTheHalfHour(found.flatMap((b) => [b.top, b.bottom]), hours.minuteAt);
  return {
    blocks: found
      .map((b) => ({ ...b, startMinute: snap(b.top), endMinute: snap(b.bottom), ...(rough ? { rough } : {}) }))
      .filter((b) => b.endMinute > b.startMinute && b.startMinute >= 0 && b.endMinute <= 1440),
    columns,
    minuteAt,
    top,
    bottom,
  };
}

/**
 * The printed hours place an edge to within ten minutes or so: they stand next
 * to their line, not on it, and a table's rows are not all equally tall. When
 * the edges themselves all fall about on half hours, those half hours are the
 * better ruler. When they do not, a college has classes at other times, and what
 * was measured stands.
 */
function onTheHalfHour(edges: number[], printed: (y: number) => number): { minuteAt: (y: number) => number; snap: (y: number) => number; rough?: true } {
  const measured = { minuteAt: printed, snap: (y: number) => Math.round(printed(y) / 5) * 5, rough: true as const };
  if (edges.length === 0) return measured;

  // How far off they are together, around the half hour as around a clock.
  const turn = (y: number) => (printed(y) / 30) * 2 * Math.PI;
  const shift = (Math.atan2(edges.reduce((sum, y) => sum + Math.sin(turn(y)), 0), edges.reduce((sum, y) => sum + Math.cos(turn(y)), 0)) / (2 * Math.PI)) * 30;
  // Classes at a quarter past would be half a turn off. That is their real time.
  if (Math.abs(shift) > 11) return measured;

  // The printed hours, stretched by a little and moved by a little.
  let line = { a: 1, b: -shift };
  const minuteAt = (y: number) => line.a * printed(y) + line.b;
  const half = (y: number) => Math.round(minuteAt(y) / 30) * 30;
  for (let round = 0; round < 4 && new Set(edges.map(half)).size > 2; round += 1) {
    const aim = edges.map((y) => ({ at: printed(y), minutes: half(y) }));
    const mx = aim.reduce((sum, e) => sum + e.at, 0) / aim.length;
    const mm = aim.reduce((sum, e) => sum + e.minutes, 0) / aim.length;
    const a = aim.reduce((sum, e) => sum + (e.at - mx) * (e.minutes - mm), 0) / aim.reduce((sum, e) => sum + (e.at - mx) ** 2, 0);
    // The hours still have the last word on how long an hour is.
    if (Math.abs(a - 1) > 0.05) break;
    line = { a, b: mm - a * mx };
  }
  const off = edges.map((y) => Math.abs(minuteAt(y) - half(y)));
  if (off.reduce((sum, o) => sum + o, 0) / off.length > 4.5) return measured;
  return { minuteAt, snap: half };
}

/**
 * How far a box's colour goes to the left and right of the part that was measured.
 * That part can start inside a letter, and the straight side of an H or a D covers
 * half the box. Only where the colour is gone at every height does the box stop.
 */
function widthOf(picture: Picture, column: { left: number; right: number }, box: { top: number; bottom: number; fill: Rgb }): { left: number; right: number } {
  const reach = Math.round((column.right - column.left) * 0.09);
  const ys = Array.from({ length: 24 }, (_, i) => Math.round(box.top + ((i + 1) * (box.bottom - box.top)) / 25));
  const filled = (x: number) => x >= 0 && x < picture.width && ys.filter((y) => apart(colourAt(picture, x, y), box.fill) <= SAME * 2).length >= 3;
  let { left, right } = column;
  while (left > column.left - reach && filled(left - 1)) left -= 1;
  while (right < column.right + reach && filled(right + 1)) right += 1;
  return { left, right };
}

/**
 * Writing in the week that is in no box: a class drawn without a colour of its
 * own. Where it stops cannot be measured, so it counts only if it says when it is.
 */
export function looseWriting(week: Week, words: Word[]): Block[] {
  return week.columns.flatMap(({ day, left, right }) => {
    const loose = words.filter(
      (w) => middleX(w) > left && middleX(w) < right && w.y0 > week.top && w.y1 < week.bottom && !week.blocks.some((b) => b.day === day && middleY(w) >= b.top && middleY(w) <= b.bottom)
    );
    return clusters(toLines(loose.filter((w) => /[\p{L}\p{N}]/u.test(w.text)))).flatMap((lines): Block[] => {
      // Specks and the odd digit are not a class.
      if (!lines.some((line) => /\p{L}{4}/u.test(line.text))) return [];
      const top = Math.max(week.top, Math.round(lines[0].y0) - 8);
      const startMinute = Math.round(week.minuteAt(lines[0].y0));
      return [{ day, startMinute, endMinute: startMinute, left, right, top, bottom: Math.round(lines[lines.length - 1].y1) + 8, fill: [255, 255, 255], loose: true }];
    });
  });
}

/** One class per box, with the words that were read in it. `first` is the first reading, which has a say when two codes disagree. */
export function classesOfWeek(blocks: Block[], wordsOf: (block: Block) => Word[], first: Word[] = []): Reading {
  const classes: ExtractedClass[] = [];
  const warnings: string[] = [];
  let guessed = false;
  for (const block of blocks) {
    const said = describe(toLines(wordsOf(block)).map((line) => line.text));
    if (!said) continue;
    const { times, ...rest } = said;
    let { startMinute, endMinute } = block;
    let told = false;
    if (times) {
      const later = !times.sure && startMinute - times.start > 360 ? 720 : 0;
      const [start, end] = [times.start + later, times.end + later];
      // What the box says beats what it measures, as long as they are about the same class.
      told = block.loose ? Math.abs(start - startMinute) <= 60 : Math.abs(start - startMinute) <= 40 && Math.abs(end - endMinute) <= 40;
      if (told) [startMinute, endMinute] = [start, end];
    }
    if (block.loose && !told) warnings.push(`“${rest.name}” has no clear start and end. Add it below.`);
    else {
      classes.push({ ...rest, days: [block.day], startMinute, endMinute });
      guessed ||= Boolean(block.rough) && !told;
    }
  }
  if (guessed) warnings.push('The start and end times may be five minutes off. Check them against your screenshot.');
  return { classes: agree(classes, first.map((w) => codeIn(w.text)).filter((code) => code !== null)), warnings };
}

/** What most of them say. Of two that say it equally often, the longer: letters get lost, not added. */
function most(values: string[], also: string[] = []): string {
  const count = (value: string) => [...values, ...also].filter((v) => v === value).length;
  return values.reduce((best, value) => (count(value) > count(best) || (count(value) === count(best) && value.length > best.length) ? value : best));
}

/**
 * A course meets a few times a week and is read afresh each time, so one bad
 * letter shows up as two courses. The same section under nearly the same code,
 * or the same name, is one course.
 */
function agree(classes: ExtractedClass[], codes: string[]): ExtractedClass[] {
  const near = (a: string, b: string) => a.length === b.length && [...a].filter((letter, i) => letter !== b[i]).length <= 1;
  const alike = (a: ExtractedClass, b: ExtractedClass) =>
    a.section === b.section && a.courseCode !== null && b.courseCode !== null && (a.courseCode === b.courseCode || (near(a.courseCode, b.courseCode) && a.name.toLowerCase() === b.name.toLowerCase()));
  return classes.map((one) => {
    const same = classes.filter((other) => alike(one, other));
    return same.length < 2 ? one : { ...one, name: most(same.map((c) => c.name)), courseCode: most(same.map((c) => c.courseCode!), codes) };
  });
}

// ---------------------------------------------------------------------------
// The list
// ---------------------------------------------------------------------------

type Line = ReturnType<typeof toLines>[number];

/** Lines that stand close together. A wider gap starts the next one. */
function clusters(lines: Line[]): Line[][] {
  if (lines.length === 0) return [];
  const height = median(lines.map((l) => l.y1 - l.y0));
  const groups: Line[][] = [];
  for (const line of lines) {
    const last = groups.at(-1);
    if (last && line.y0 - last[last.length - 1].y1 < height * 1.15) last.push(line);
    else groups.push([line]);
  }
  return groups;
}

/** "Monday", "Lundi 18 janvier": the name of a day and at most its date. "Sam Oliveira" is a person. */
function dayHeading(text: string): number | null {
  const [first = '', ...date] = text.split(/[\s,.]+/).filter(Boolean);
  const isDate = date.length <= 3 && date.some((p) => /^\d/.test(p)) && date.every((p) => /^(\d{1,4}(st|nd|rd|th|er)?|\p{L}{3,9})$/iu.test(p));
  return !timeRange(text) && (date.length === 0 || isDate) ? dayOf(first) : null;
}

/** "Mon 08:00 - 10:00, room D-210", with whatever comes after. */
function meeting(text: string): { day: number; start: number; end: number; rest: string } | null {
  const line = tidy(text);
  const day = dayOf(line.split(/[\s,.:]+/)[0] ?? '');
  const times = day ? timeRange(line) : null;
  // The time comes right after the day, or the day is only the start of a name.
  if (!day || !times || !/^\p{L}+[\s.,:]*(?:from|de)?\s*$/iu.test(line.slice(0, line.indexOf(times.said)))) return null;
  return { day, start: times.start, end: times.end, rest: line.slice(line.indexOf(times.said) + times.said.length) };
}

/** Lines that say their own day and time. No box, no measuring. */
export function readList(words: Word[]): Reading {
  const lines = toLines(words);
  const classes: ExtractedClass[] = [];
  const warnings: string[] = [];

  // A class, and under it a line for each time it meets.
  let above: string[] = [];
  let course: Said | null = null;
  let met = false;
  for (const line of lines) {
    const at = meeting(line.text);
    if (!at) {
      if (met) [above, course, met] = [[], null, false];
      // The number of the class in the list, in front of its name.
      above.push(line.text.replace(/^\W*\d{1,2}[.)]?\s+(?=\p{Lu})/u, ''));
      continue;
    }
    if (!course) {
      // The name is on the line above the code, whatever else the page says before it.
      const codeAt = above.findIndex((text) => codeIn(text));
      course = describe(codeAt >= 0 ? above.slice(Math.max(0, codeAt - 1)) : above.slice(-1));
    }
    met = true;
    if (!course) {
      warnings.push(`A class on ${line.text} has no name we could read. Add it below.`);
      continue;
    }
    const { times: _times, ...rest } = course;
    classes.push({ ...rest, room: roomIn(at.rest) ?? rest.room, days: [at.day], startMinute: at.start, endMinute: at.end });
  }
  if (classes.length > 0) return { classes, warnings };

  // One day after another, each with its classes under it.
  const days: { day: number; lines: Line[] }[] = [];
  for (const line of lines) {
    const day = dayHeading(line.text);
    if (day) days.push({ day, lines: [] });
    else days.at(-1)?.lines.push(line);
  }
  for (const { day, lines: under } of days) {
    const entries: Line[][] = [];
    for (const group of clusters(under)) {
      const at = group.flatMap((line, i) => (timeRange(line.text) ? [i] : []));
      if (at.length === 0) entries.at(-1)?.push(...group);
      // Several in one group, each starting with its time.
      else if (at.length > 1 && at[0] === 0) at.forEach((from, i) => entries.push(group.slice(from, at[i + 1])));
      else entries.push(group);
    }
    for (const entry of entries) {
      const said = describe(entry.map((line) => line.text));
      if (!said?.times) continue;
      const { times, ...rest } = said;
      classes.push({ ...rest, days: [day], startMinute: times.start, endMinute: times.end });
    }
  }
  return { classes, warnings };
}

// src/domain/__tests__/scheduleReader.test.ts
//
// Pictures painted here, with made-up classes, and the words a reader would find
// in them. Never a real student's schedule: this repository is public.
import { describe, expect, it } from 'vitest';
import {
  blackOnWhite,
  classesOfWeek,
  dayOf,
  describe as describeClass,
  findWeek,
  looseWriting,
  readList,
  timeRange,
  type Picture,
  type Word,
} from '../scheduleReader';

type Rgb = [number, number, number];
const WHITE: Rgb = [255, 255, 255];
const GREY: Rgb = [238, 238, 238];
const RULE: Rgb = [221, 221, 221];
const BLACK: Rgb = [0, 0, 0];

class Page implements Picture {
  data: Uint8ClampedArray;
  words: Word[] = [];
  constructor(public width: number, public height: number, public paper: Rgb = WHITE) {
    this.data = new Uint8ClampedArray(width * height * 4);
    this.box(0, 0, width, height, paper);
  }
  box(x0: number, y0: number, x1: number, y1: number, colour: Rgb) {
    for (let y = Math.max(0, y0); y < Math.min(this.height, y1); y += 1)
      for (let x = Math.max(0, x0); x < Math.min(this.width, x1); x += 1) this.data.set([...colour, 255], (y * this.width + x) * 4);
  }
  /** Writing: thin strokes with gaps, which is all the pixels have to look like, and the words themselves. */
  write(text: string, x: number, y: number, ink: Rgb = BLACK, height = 14) {
    let at = x;
    for (const word of text.split(' ')) {
      const width = word.length * 8;
      for (let stroke = at; stroke < at + width - 2; stroke += 5) this.box(stroke, y, stroke + 2, y + height, ink);
      this.words.push({ text: word, x0: at, y0: y, x1: at + width - 2, y1: y + height });
      at += width + 6;
    }
  }
}

interface Class {
  day: number;
  start: number;
  end: number;
  lines: string[];
  fill?: Rgb;
}
const CLASSES: Class[] = [
  { day: 1, start: 480, end: 570, lines: ['Marine Biology', '101-SN1-RE sec.00004', 'Classroom D-210 L', 'Nora Castell', 'Classroom'] },
  { day: 1, start: 570, end: 660, lines: ['World Religions', '370-101-VA sec.00002', 'Classroom B-317', 'Sam Oliveira', 'Classroom'] },
  { day: 3, start: 600, end: 720, lines: ['Marine Biology', '101-SN1-RE sec.00004', 'Classroom D-341', 'Nora Castell', 'Classroom'] },
  { day: 5, start: 780, end: 960, lines: ['Studio Drawing', '510-103-DW sec.00011', '4C.12', 'Omar Haddad', 'Online'] },
];
const COLUMN = 190;
const GUTTER = 70;
const TOP = 60;
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const at = (minutes: number) => `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;

/** Omnivox's week: a table with grey where there is nothing, and every hour printed under and over its line. */
function omnivox({ days = DAYS, empty = GREY, rule = RULE, rows = () => 40, classes = CLASSES }: { days?: string[]; empty?: Rgb; rule?: Rgb; rows?: (row: number) => number; classes?: Class[] } = {}) {
  const tops = [TOP];
  for (let row = 0; row < 20; row += 1) tops.push(tops[row] + rows(row));
  const page = new Page(GUTTER + COLUMN * 5 + 20, tops[20] + 60);
  const y = (minutes: number) => tops[(minutes - 480) / 30];
  days.forEach((day, i) => page.write(day, GUTTER + i * COLUMN + 60, 30));
  for (let row = 0; row < 20; row += 1) {
    page.write(at(480 + row * 30), 12, tops[row] + 3, BLACK, 12);
    page.write(at(510 + row * 30), 12, tops[row + 1] - 15, BLACK, 12);
    for (let day = 0; day < 5; day += 1) page.box(GUTTER + day * COLUMN, tops[row], GUTTER + (day + 1) * COLUMN, tops[row + 1], empty);
    page.box(0, tops[row], GUTTER + COLUMN * 5, tops[row] + 1, rule);
  }
  for (const { day, start, end, lines } of classes) {
    const left = GUTTER + (day - 1) * COLUMN;
    page.box(left, y(start) + 1, left + COLUMN, y(end), WHITE);
    lines.forEach((line, i) => page.write(line, left + 8, y(start) + 10 + i * 20));
  }
  for (let day = 0; day <= 5; day += 1) page.box(GUTTER + day * COLUMN, TOP, GUTTER + day * COLUMN + 1, tops[20], rule);
  return page;
}

/** A calendar app: coloured boxes on one paper, an hour at a time. */
function calendar({ paper = WHITE, ink = BLACK, classes = CLASSES, label = (h: number) => `${((h + 11) % 12) + 1} ${h < 12 ? 'AM' : 'PM'}`, outline, inside = 8 }: { paper?: Rgb; ink?: Rgb; classes?: Class[]; label?: (hour: number) => string; outline?: Rgb; inside?: number } = {}) {
  const page = new Page(GUTTER + COLUMN * 5 + 10, 980, paper);
  const y = (minutes: number) => TOP + 30 + Math.round(((minutes - 420) / 60) * 70);
  ['MON', 'TUE', 'WED', 'THU', 'FRI'].forEach((day, i) => page.write(day, GUTTER + i * COLUMN + 80, 24, ink));
  for (let hour = 7; hour <= 19; hour += 1) {
    page.box(GUTTER, y(hour * 60), page.width, y(hour * 60) + 1, paper === WHITE ? RULE : [42, 42, 46]);
    page.write(label(hour), 8, y(hour * 60) - 7, ink, 14);
  }
  const fills: Rgb[] = paper === WHITE ? [[188, 215, 255], [255, 201, 217], [197, 238, 211]] : [[36, 73, 122], [122, 47, 74], [45, 97, 72]];
  classes.forEach(({ day, start, end, lines, fill }, i) => {
    const left = GUTTER + (day - 1) * COLUMN;
    if (outline) page.box(left + 1, y(start), left + COLUMN - 2, y(end), outline);
    page.box(left + 2, y(start) + 1, left + COLUMN - 3, y(end) - 1, fill ?? fills[i % 3]);
    lines.forEach((line, n) => page.write(line, left + 2 + inside, y(start) + 6 + n * 18, ink));
  });
  return page;
}

function read(page: Page) {
  const week = findWeek(page.words, page);
  if ('problem' in week) return week;
  const blocks = [...week.blocks, ...looseWriting(week, page.words)];
  return classesOfWeek(blocks, (b) => page.words.filter((w) => w.x0 >= b.left - 4 && w.x1 <= b.right + 4 && (w.y0 + w.y1) / 2 > b.top && (w.y0 + w.y1) / 2 < b.bottom));
}
const when = (page: Page) => {
  const result = read(page);
  return 'problem' in result ? result.problem : result.classes.map((c) => [c.days[0], c.startMinute, c.endMinute, c.name]).sort();
};
const TRUTH = CLASSES.map((c) => [c.day, c.start, c.end, c.lines[0]]).sort();

describe('the edge of a box', () => {
  const oneHour: Class[] = CLASSES.map((c) => ({ ...c, end: c.start + 60, lines: c.lines.slice(0, 3) }));
  // Measuring starts 13 pixels into the column, which can be the straight side of the first letter.
  it.each([[1], [3], [6], [8], [9], [10], [11], [12], [13], [16]])('is not taken for a letter %i pixels inside it', (inside) => {
    for (const outline of [undefined, [85, 102, 119] as Rgb]) {
      const page = calendar({ classes: oneHour, outline, inside });
      const week = findWeek(page.words, page);
      if ('problem' in week) throw new Error(week.problem);
      expect(week.blocks).toHaveLength(oneHour.length);
      for (const block of week.blocks) {
        const column = GUTTER + (block.day - 1) * COLUMN;
        expect(block.left).toBe(column + 2);
        expect(block.right).toBe(column + COLUMN - 4);
      }
    }
  });
});

describe('a week from Omnivox', () => {
  it('finds every class, its time and everything it says', () => {
    const result = read(omnivox());
    if ('problem' in result) throw new Error(result.problem);
    expect(result.warnings).toEqual([]);
    expect(result.classes).toHaveLength(4);
    expect(result.classes[0]).toEqual({
      name: 'Marine Biology',
      courseCode: '101-SN1-RE',
      section: '00004',
      room: 'D-210',
      instructor: 'Nora Castell',
      days: [1],
      startMinute: 480,
      endMinute: 570,
    });
  });

  it('keeps two classes apart that follow each other with only a line between them', () => {
    expect(when(omnivox())).toEqual(TRUTH);
  });

  it('reads the days in French', () => {
    expect(when(omnivox({ days: ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi'] }))).toEqual(TRUTH);
  });

  it('is right when some rows of the table are taller than others', () => {
    expect(when(omnivox({ rows: (row) => (row < 4 ? 47 : 39) }))).toEqual(TRUTH);
  });

  it('goes by the lines when an empty slot is as white as a class', () => {
    expect(when(omnivox({ empty: WHITE, rule: [153, 153, 153] }))).toEqual(TRUTH);
  });

  it('works out a day and an hour the reader missed or misread', () => {
    const page = omnivox();
    page.words = page.words.filter((w) => w.text !== 'Monday' && w.text !== 'Friday' && w.text !== '8:00');
    // "10:00" often comes out as "0:00", and a header with a letter wrong.
    for (const word of page.words) {
      if (word.text === '10:00') word.text = '0:00';
      if (word.text === 'Tuesday') word.text = 'Tuesdav';
    }
    expect(when(page)).toEqual(TRUTH);
  });

  it('leaves out a lunch hour', () => {
    const page = omnivox({ classes: [...CLASSES, { day: 2, start: 720, end: 780, lines: ['Activity Period'] }] });
    expect(when(page)).toEqual(TRUTH);
  });

  it('settles on one course when one letter of its code was misread', () => {
    const page = omnivox();
    page.words.filter((w) => w.text === '101-SN1-RE')[1].text = '101-5N1-RE';
    // The first reading saw it right a second time.
    const week = findWeek(page.words, page);
    if ('problem' in week) throw new Error(week.problem);
    const { classes } = classesOfWeek(
      week.blocks,
      (b) => page.words.filter((w) => w.x0 >= b.left - 4 && w.x1 <= b.right + 4 && w.y0 > b.top && w.y1 < b.bottom),
      [{ text: '101-SN1-RE', x0: 0, y0: 0, x1: 0, y1: 0 }]
    );
    expect(new Set(classes.filter((c) => c.name === 'Marine Biology').map((c) => c.courseCode))).toEqual(new Set(['101-SN1-RE']));
  });
});

describe('a week from a calendar app', () => {
  it('reads coloured boxes on white, with hours like 1 PM', () => {
    expect(when(calendar())).toEqual(TRUTH);
  });

  it('reads light writing on black', () => {
    expect(when(calendar({ paper: [17, 17, 19], ink: [221, 221, 221] }))).toEqual(TRUTH);
  });

  it('knows 1:00 comes after 12:00', () => {
    expect(when(calendar({ label: (h) => `${((h + 11) % 12) + 1}:00` }))).toEqual(TRUTH);
  });

  it('reads 8 h as they write it in French', () => {
    expect(when(calendar({ label: (h) => `${h} h` }))).toEqual(TRUTH);
  });

  const odd: Class[] = [
    { day: 1, start: 495, end: 545, lines: ['Marine Biology'] },
    { day: 2, start: 670, end: 750, lines: ['World Religions'] },
    { day: 4, start: 555, end: 605, lines: ['Studio Drawing'] },
  ];

  it('says to check the times when classes are not on the half hour', () => {
    const result = read(calendar({ classes: odd }));
    if ('problem' in result) throw new Error(result.problem);
    result.classes.forEach((c, i) => {
      expect(Math.abs(c.startMinute - odd[i].start)).toBeLessThanOrEqual(5);
      expect(Math.abs(c.endMinute - odd[i].end)).toBeLessThanOrEqual(5);
    });
    expect(result.warnings.join()).toContain('five minutes off');
  });

  it('believes a box that says its own time', () => {
    const said = odd.map((c) => ({ ...c, lines: [...c.lines, `${at(c.start)} - ${at(c.end)}`] }));
    const result = read(calendar({ classes: said }));
    if ('problem' in result) throw new Error(result.problem);
    expect(result.classes.map((c) => [c.startMinute, c.endMinute])).toEqual(odd.map((c) => [c.start, c.end]));
    expect(result.warnings).toEqual([]);
  });

  it('never drops a class without a box in silence', () => {
    const bare = (lines: string[]) => read(calendar({ classes: [...CLASSES.slice(0, 3), { day: 4, start: 660, end: 780, lines, fill: WHITE }] }));
    const says = bare(['French Language', '11:00 - 13:00']);
    const silent = bare(['French Language', 'C-119']);
    if ('problem' in says || 'problem' in silent) throw new Error('not a week');
    expect(says.classes.at(-1)).toMatchObject({ name: 'French Language', days: [4], startMinute: 660, endMinute: 780 });
    expect(silent.classes).toHaveLength(3);
    expect(silent.warnings.join()).toContain('French Language');
  });
});

describe('a picture that cannot be read as a week', () => {
  it('says whether the days, the hours or the words are missing', () => {
    const page = omnivox();
    const without = (gone: (w: Word) => boolean) => findWeek(page.words.filter((w) => !gone(w)), page);
    expect(without((w) => DAYS.includes(w.text))).toEqual({ problem: 'days' });
    expect(without((w) => /^\d{1,2}:\d\d$/.test(w.text))).toEqual({ problem: 'hours' });
    expect(findWeek([], page)).toEqual({ problem: 'words' });
  });

  it('makes nothing of a chat that mentions days and times', () => {
    const page = new Page(700, 300);
    page.write('are you coming on Monday or Tuesday', 20, 20);
    page.write('Monday works I finish at 3:30 see you in D-210', 20, 60);
    page.write('we still have questions 4 to 9 before Friday', 20, 100);
    expect(findWeek(page.words, page)).toEqual({ problem: 'days' });
    expect(readList(page.words).classes).toEqual([]);
  });
});

describe('a list', () => {
  const list = (lines: [string, number?][]) => {
    const page = new Page(900, 40 + lines.length * 40);
    let y = 10;
    for (const [text, gap = 6] of lines) {
      page.write(text, 20, (y += gap));
      y += 14;
    }
    return readList(page.words);
  };

  it.each([
    ['English', ['Short schedule Winter 2027', '1 Marine Biology', '101-SN1-RE sec.00004, prof.: Nora Castell from 19-Jan to 14-May', 'Mon 08:00 - 09:30, room D-210 (Lab)', 'Wed 10:00 - 12:00, room D-341 (Theory)', '2 World Religions', '370-101-VA sec.00002, prof.: Sam Oliveira from 19-Jan to 14-May', 'Mon 09:30 - 11:00, room B-317 (Theory)']],
    ['French', ['Horaire abrégé Hiver 2027', '1 Marine Biology', '101-SN1-RE gr.00004, prof.: Nora Castell du 19-jan au 14-mai', 'Lun 08:00 - 09:30, local D-210 (Lab)', 'Mer 10:00 - 12:00, local D-341 (Theorie)', '2 World Religions', '370-101-VA gr.00002, prof.: Sam Oliveira du 19-jan au 14-mai', 'Lun 09:30 - 11:00, local B-317 (Theorie)']],
  ])('reads Omnivox’s short version in %s', (_, lines) => {
    const { classes, warnings } = list(lines.map((line) => [line]));
    expect(warnings).toEqual([]);
    expect(classes).toEqual([
      { name: 'Marine Biology', courseCode: '101-SN1-RE', section: '00004', room: 'D-210', instructor: 'Nora Castell', days: [1], startMinute: 480, endMinute: 570 },
      { name: 'Marine Biology', courseCode: '101-SN1-RE', section: '00004', room: 'D-341', instructor: 'Nora Castell', days: [3], startMinute: 600, endMinute: 720 },
      { name: 'World Religions', courseCode: '370-101-VA', section: '00002', room: 'B-317', instructor: 'Sam Oliveira', days: [1], startMinute: 570, endMinute: 660 },
    ]);
  });

  it('reads one day after another', () => {
    const { classes } = list([['Monday'], ['8:00 AM - 9:30 AM', 24], ['Marine Biology'], ['D-210'], ['11:30 AM - 1:00 PM', 24], ['World Religions'], ['B-317'], ['Thursday 21 January', 30], ['Studio Drawing', 24], ['1:00 PM - 4:00 PM']]);
    expect(classes.map((c) => [c.days[0], c.startMinute, c.endMinute, c.name, c.room])).toEqual([
      [1, 480, 570, 'Marine Biology', 'D-210'],
      [1, 690, 780, 'World Religions', 'B-317'],
      [4, 780, 960, 'Studio Drawing', null],
    ]);
  });
});

describe('what a class says', () => {
  it('reads the rooms of both colleges', () => {
    expect(describeClass(['Marine Biology', '101-SN1-RE sec.00004', 'Classroom D-210 L'])?.room).toBe('D-210');
    expect(describeClass(['Marine Biology', '101-SN1-RE sec.00004', '4C.12'])?.room).toBe('4C.12');
    expect(describeClass(['Marine Biology', '101-SN1-RE sec.00004', 'Classroom GYM'])?.room).toBe('GYM');
  });

  it('does not take the time for a room, or the way it is given for a teacher', () => {
    expect(describeClass(['Marine Biology', '9:00 AM - 11:00 AM'])).toMatchObject({ name: 'Marine Biology', room: null });
    expect(describeClass(['Marine Biology', '101-SN1-RE', 'En ligne'])?.instructor).toBeNull();
  });

  it('puts a name back together that broke over two lines', () => {
    expect(describeClass(['Chemistry of', 'Solutions', '202-SN2-RE sec.00002'])?.name).toBe('Chemistry of Solutions');
  });
});

describe('days and times', () => {
  it('knows the days in both languages, and one letter off', () => {
    expect(['Monday', 'MAR.', 'mercredi', 'Thurs', 'Vendredl', 'sat', 'Dimanche'].map(dayOf)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(['Money', 'D-210', 'Mo', 'Marine'].map(dayOf)).toEqual([null, null, null, null]);
  });

  it.each([
    ['8:00 - 9:30', 480, 570],
    ['08h30 à 10h00', 510, 600],
    ['11:00 - 1:00', 660, 780],
    ['1:00 - 2:30 PM', 780, 870],
    ['11:30 - 1:00 PM', 690, 780],
    ['8:00 AM – 9:15 AM', 480, 555],
  ])('reads %s', (text, start, end) => {
    expect(timeRange(text)).toMatchObject({ start, end });
  });

  it.each(['questions 4 to 9', '19-Jan to 14-May', '202-SN2-RE', '10:00 - 9:00 AM tomorrow at 3', 'pages 12 - 14'])('makes no time of “%s”', (text) => {
    expect(timeRange(text)).toBeNull();
  });
});

describe('black on white', () => {
  const inkAt = (picture: Picture, x: number, y: number) => picture.data[(y * picture.width + x) * 4];

  it('gives the same writing whether it was light on dark or dark on light, and drops the lines', () => {
    for (const [paper, ink, line] of [[WHITE, BLACK, RULE], [[17, 17, 19], [230, 230, 230], [60, 60, 64]]] as [Rgb, Rgb, Rgb][]) {
      const page = new Page(300, 120, paper);
      page.box(0, 60, 300, 61, line);
      page.box(150, 0, 151, 120, line);
      page.write('Marine', 20, 20, ink);
      const flat = blackOnWhite(page);
      expect(inkAt(flat, 20, 25)).toBeLessThan(40);
      expect([inkAt(flat, 23, 25), inkAt(flat, 100, 60), inkAt(flat, 150, 100), inkAt(flat, 200, 90)]).toEqual([255, 255, 255, 255]);
    }
  });
});

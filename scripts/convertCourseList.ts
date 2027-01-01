// scripts/convertCourseList.ts
//
// The lists of the two colleges come in a shape of their own each. This makes one
// shape of both (src/domain/courseList.ts), and refuses a file it does not fully
// understand: a wrong hour in a list is a wrong hour in the schedule of
// everybody who picks that class.
//
// Run it with scripts/course-list.mjs. Node reads this file as it is, so it may
// only import types from the app.
import type { Course, CourseList, Meeting, Section } from '../src/domain/courseList';

export interface Counts {
  courses: number;
  sections: number;
  meetings: number;
  /** Sections the list has no weekly times for. They are kept, and cannot be added. */
  withoutTimes: number;
  /** Sections that run for part of the semester. */
  partOfTerm: number;
}

/** The limits a class has in the app (src/domain/schema.ts). */
const LONGEST = { name: 120, teacher: 120, room: 60 };

const COLLEGES = ['vanier', 'dawson'];

/** What to call a course whose sections all have titles of their own. */
const SUBJECTS: Record<string, string> = { '109': 'Physical Education', '345': 'Humanities', '602': 'French', '603': 'English' };

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** By the last digit of a term: its name, and the months its classes can fall in. */
const SEASONS: Record<string, { name: string; from: number; to: number }> = {
  '1': { name: 'Winter', from: 1, to: 7 },
  '2': { name: 'Summer', from: 5, to: 9 },
  '3': { name: 'Fall', from: 8, to: 12 },
};

/** A section as its file has it, with the days and hours already understood. */
interface Listed {
  code: string;
  id: string;
  title: string;
  slots: { day: number; start: number; end: number; room?: string; teachers: string[] }[];
  only?: Section['only'];
}

const ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", '#39': "'", lt: '<', gt: '>', nbsp: ' ' };
const tidy = (text: string) =>
  text
    .replace(/&(#?\w+);/g, (whole, name: string) => ENTITIES[name] ?? whole)
    .replace(/\s+/g, ' ')
    .trim();

/** As many whole ones as there is room for. */
function fit(all: readonly string[], longest: number): string {
  const [first = '', ...rest] = [...new Set(all)];
  return rest.reduce((text, next) => (`${text}, ${next}`.length <= longest ? `${text}, ${next}` : text), first);
}

function minute(hour: string, past: string): number | null {
  const [h, m] = [Number(hour), Number(past)];
  return h <= 23 && m <= 59 ? h * 60 + m : null;
}

/** One meeting an hour, whatever number of rooms and teachers it has. */
function meetingsOf(slots: Listed['slots']): Meeting[] {
  const hours = new Map<string, Listed['slots']>();
  for (const slot of slots) {
    const key = [slot.day, slot.start, slot.end].join();
    hours.set(key, [...(hours.get(key) ?? []), slot]);
  }
  return [...hours.values()]
    .map((same) => {
      const { day, start, end } = same[0];
      const room = fit(same.flatMap((s) => s.room ?? []), LONGEST.room);
      const teacher = fit(same.flatMap((s) => s.teachers), LONGEST.teacher);
      return { day, start, end, ...(room && { room }), ...(teacher && { teacher }) };
    })
    .sort((a, b) => a.day - b.day || a.start - b.start);
}

/** What more than half of the sections are called. */
function mostCalled(sections: readonly Listed[]): string | null {
  const count = (title: string) => sections.filter((s) => s.title === title).length;
  return sections.find((s) => count(s.title) > sections.length / 2)?.title ?? null;
}

function toCourses(listed: readonly Listed[], nameOf: (code: string, sections: readonly Listed[]) => string): Course[] {
  const courses = new Map<string, Map<string, Listed>>();
  for (const one of listed) {
    const sections = courses.get(one.code) ?? new Map<string, Listed>();
    const twin = sections.get(one.id);
    // Listed twice: the same hours fall together in meetingsOf.
    sections.set(one.id, twin ? { ...twin, slots: [...twin.slots, ...one.slots] } : one);
    courses.set(one.code, sections);
  }
  return [...courses]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([code, sections]) => {
      const all = [...sections.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
      const name = nameOf(code, all);
      return {
        code,
        name,
        sections: all.map(({ id, title, slots, only }) => {
          const meetings = meetingsOf(slots);
          if (Math.max(title.length, name.length) > LONGEST.name) throw new Error(`${code} ${id}: the name is too long.`);
          return { id, ...(title && title !== name && { title }), ...(only && meetings.length > 0 && { only }), meetings };
        }),
      };
    });
}

// ---------------------------------------------------------------------------
// Vanier: { "101": [{ section, title, courseId, classes: [{ teacher, day, time, room }] }] }
// ---------------------------------------------------------------------------

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
interface VanierSection {
  section: string;
  title: string;
  courseId: string;
  classes: { teacher: string; day: string; time: string; room: string }[];
}

function fromVanier(file: object): Listed[] {
  const sections = Object.values(file).flat() as VanierSection[];
  return sections.map((s) => {
    if (typeof s?.courseId !== 'string' || typeof s.section !== 'string' || !Array.isArray(s.classes)) throw new Error('This is not Vanier’s file.');
    return {
      code: s.courseId,
      id: s.section,
      title: tidy(s.title),
      slots: s.classes.map((c) => {
        const day = DAYS.indexOf(c.day) + 1;
        const [, fromHour, fromPast, toHour, toPast] = /^(\d{1,2}):(\d{2}) ?- ?(\d{1,2}):(\d{2})$/.exec(c.time) ?? [];
        const [start, end] = [minute(fromHour, fromPast), minute(toHour, toPast)];
        if (day === 0 || start === null || end === null || end <= start) throw new Error(`${s.courseId} ${s.section}: cannot read “${c.day} ${c.time}”.`);
        const room = tidy(c.room);
        // "Last, First". Omnivox writes the first name first, and so does the app.
        const teacher = tidy(c.teacher).split(', ').reverse().join(' ');
        return { day, start, end, ...(/^TB[AD]\b/.test(room) ? {} : { room }), teachers: teacher ? [teacher] : [] };
      }),
    };
  });
}

// ---------------------------------------------------------------------------
// Dawson: { "574-2A1-DW": { courseName, sections: [{ ID, teacher, schedule: [["F", "830", "1130"]], title?, note? }] } }
// ---------------------------------------------------------------------------

const LETTERS = ['M', 'T', 'W', 'R', 'F'];
/** In place of a letter, for a class that is not every week. What follows is then a time of day and a place. */
const A_DATE = /^(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day ([A-Z][a-z]+) (\d{1,2}), (\d{4})$/;
/** "COMPRESSED: Jan.22 to Mar. 12, 2027". Some say weeks instead, which are nothing to go by. */
const PART = new RegExp(`COMPRESSED:\\s*(${MONTHS.join('|')})[a-z]*\\.?\\s*(\\d{1,2})\\s+to\\s+(${MONTHS.join('|')})[a-z]*\\.?\\s*(\\d{1,2})`, 'i');

interface DawsonCourse {
  courseName: string;
  sections: { ID: string; teacher: string; schedule: [string | null, string, string][]; title?: string; note?: string }[];
}

const monthOf = (name: string) => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;
const two = (n: number | string) => String(n).padStart(2, '0');

function fromDawson(file: object, term: string): { listed: Listed[]; names: Map<string, string> } {
  const year = term.slice(0, 4);
  const season = SEASONS[term.slice(4)];
  const names = new Map<string, string>();
  const dates: boolean[] = [];

  const listed = Object.entries(file as Record<string, DawsonCourse>).flatMap(([code, course]) => {
    if (typeof course?.courseName !== 'string' || !Array.isArray(course.sections)) throw new Error('This is not Dawson’s file.');
    names.set(code, tidy(course.courseName));
    return course.sections.map((s): Listed => {
      const wrong = (what: string) => new Error(`${code} ${s.ID}: cannot read “${what}”.`);
      const teachers = s.teacher.split(',').map(tidy).filter((name) => name && !/^TBA\b/.test(name));
      const slots = s.schedule.flatMap(([day, from, to]) => {
        const date = A_DATE.exec(day ?? '');
        if (date) dates.push(date[3] === year && monthOf(date[1]) >= season.from && monthOf(date[1]) <= season.to);
        if (day === null || date) return [];
        const [, fromHour, fromPast] = /^(\d{1,2})(\d{2})$/.exec(from) ?? [];
        const [, toHour, toPast] = /^(\d{1,2})(\d{2})$/.exec(to) ?? [];
        const [start, end] = [minute(fromHour, fromPast), minute(toHour, toPast)];
        if (!LETTERS.includes(day) || start === null || end === null || end <= start) throw wrong(`${day} ${from} ${to}`);
        return [{ day: LETTERS.indexOf(day) + 1, start, end, teachers }];
      });
      // The year is the term's: one of the notes has last year's.
      const [, fromMonth, fromDay, toMonth, toDay] = PART.exec(s.note ?? '') ?? [];
      const only: Section['only'] = fromMonth ? [`${year}-${two(monthOf(fromMonth))}-${two(fromDay)}`, `${year}-${two(monthOf(toMonth))}-${two(toDay)}`] : undefined;
      return { code, id: s.ID, title: tidy(s.title ?? ''), slots, only };
    });
  });
  if (dates.length > 0 && dates.filter(Boolean).length < dates.length / 2) throw new Error(`The dates in this file are not in ${season.name} ${year}.`);
  return { listed, names };
}

export function convertCourseList(school: string, term: string, file: unknown): { list: CourseList; counts: Counts } {
  if (!COLLEGES.includes(school)) throw new Error(`The college is vanier or dawson, not “${school}”.`);
  if (!/^20\d\d[123]$/.test(term)) throw new Error(`A term is a year and 1 (winter), 2 (summer) or 3 (fall), like 20271. Not “${term}”.`);
  const college = school === 'vanier' ? 'Vanier' : 'Dawson';
  if (typeof file !== 'object' || file === null) throw new Error(`This is not ${college}’s file.`);

  let courses: Course[];
  if (school === 'vanier') {
    courses = toCourses(fromVanier(file), (code, sections) => mostCalled(sections) ?? SUBJECTS[code.slice(0, 3)] ?? code);
  } else {
    const { listed, names } = fromDawson(file, term);
    courses = toCourses(listed, (code) => names.get(code)!);
  }
  const sections = courses.flatMap((c) => c.sections);
  if (sections.length === 0) throw new Error('There are no sections in this file.');

  return {
    list: { school, term, courses },
    counts: {
      courses: courses.length,
      sections: sections.length,
      meetings: sections.reduce((sum, s) => sum + s.meetings.length, 0),
      withoutTimes: sections.filter((s) => s.meetings.length === 0).length,
      partOfTerm: sections.filter((s) => s.only).length,
    },
  };
}

/** A course on each line, so git shows what changed between two versions of a list. */
export function fileText({ courses, ...about }: CourseList): string {
  return `${JSON.stringify(about).slice(0, -1)},"courses":[\n${courses.map((course) => JSON.stringify(course)).join(',\n')}\n]}\n`;
}

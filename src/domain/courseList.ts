// src/domain/courseList.ts
//
// A college's course list: every course, its sections and when they meet. The
// files are made by scripts/course-list.mjs, and looked through on the student's own device. Nothing typed or picked here
// is sent anywhere.
import { WEEKDAY_LABELS } from './constants';
import { plainCode, plainSection } from './text';
import { formatMinuteRange } from './time';
import type { ExtractedClass } from './types';
import type { DateKey } from './zonedTime';

/** One slot in the week. */
export interface Meeting {
  /** 1 (Monday) to 7. */
  day: number;
  start: number;
  end: number;
  room?: string;
  teacher?: string;
}

export interface Section {
  /** As the college writes it: "00001". */
  id: string;
  /** Its own name, when that is not the course's: "Basketball". */
  title?: string;
  /** Its first and last day, for one that runs for part of the semester. */
  only?: [DateKey, DateKey];
  /** Empty when the list has no weekly times for it. */
  meetings: Meeting[];
}

export interface Course {
  /** "101-SN1-RE". */
  code: string;
  name: string;
  sections: Section[];
}

export interface CourseList {
  /** An id from schools.ts. */
  school: string;
  /** As Omnivox writes it: "20271" is winter 2027. */
  term: string;
  courses: Course[];
}

/**
 * What was loaded, if it is the list that was asked for. An address that does
 * not exist answers with the home page, so "it loaded" says nothing. What is in
 * a list is checked before it ships, by lists.test.ts.
 */
export function readCourseList(value: unknown, school: string, term: string): CourseList | null {
  const list = (value ?? {}) as Partial<CourseList>;
  if (list.school !== school || list.term !== term) return null;
  return Array.isArray(list.courses) && list.courses.length > 0 ? (list as CourseList) : null;
}

/** What Omnivox calls the class: a section's own title wins over the course's name. */
export const classNameOf = (course: Course, section: Section) => section.title ?? course.name;

const byTime = (a: Meeting, b: Meeting) => a.day - b.day || a.start - b.start;

/** The section as it goes in a schedule. One class a time, a room and a teacher. */
export function sectionClasses(course: Course, section: Section): ExtractedClass[] {
  const classes: ExtractedClass[] = [];
  for (const { day, start, end, room = null, teacher = null } of [...section.meetings].sort(byTime)) {
    const same = classes.find((c) => c.startMinute === start && c.endMinute === end && c.room === room && c.instructor === teacher);
    if (same) same.days.push(day);
    else {
      classes.push({
        name: classNameOf(course, section),
        instructor: teacher,
        room,
        courseCode: course.code,
        section: section.id,
        days: [day],
        startMinute: start,
        endMinute: end,
      });
    }
  }
  return classes;
}

/** "Mon, Wed 8:00 – 10:00 AM", a line for each time. */
export function timesOf(meetings: readonly Meeting[]): string[] {
  const times: { days: number[]; start: number; end: number }[] = [];
  for (const { day, start, end } of [...meetings].sort(byTime)) {
    const same = times.find((t) => t.start === start && t.end === end);
    if (same) same.days.push(day);
    else times.push({ days: [day], start, end });
  }
  return times.map(({ days, start, end }) => `${days.map((d) => WEEKDAY_LABELS[d]).join(', ')} ${formatMinuteRange(start, end)}`);
}

export function findSection(list: CourseList, code: string | null, id: string | null): { course: Course; section: Section } | null {
  const [plain, number] = [plainCode(code), plainSection(id)];
  if (!plain || !number) return null;
  const course = list.courses.find((c) => plainCode(c.code) === plain);
  const section = course?.sections.find((s) => plainSection(s.id) === number);
  return course && section ? { course, section } : null;
}

export function isOfSection(one: ExtractedClass, course: Course, section: Section): boolean {
  return plainCode(one.courseCode) === plainCode(course.code) && plainSection(one.section) === plainSection(section.id);
}

export function hasSection(classes: readonly ExtractedClass[], course: Course, section: Section): boolean {
  return classes.some((one) => isOfSection(one, course, section));
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

export interface Found {
  course: Course;
  /** Set when what was typed is the title of some sections, and not the course itself. */
  title: string | null;
  sections: Section[];
}

/**
 * Every student has one of each, every semester. The lists call them "Literary
 * Genres" or "Knowledge", and students call them this.
 */
const SUBJECTS: Record<string, readonly string[]> = {
  '109': ['physical', 'education', 'gym'],
  '345': ['humanities'],
  '602': ['french'],
  '603': ['english'],
};

const NUMERALS = new Map(['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'].map((numeral, i) => [numeral, String(i + 1)]));

/** In small letters, without accents or punctuation. */
export const plainWords = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
const withoutApostrophes = (text: string) => text.replace(/['’]/g, '');

/** "L'art II" can be looked for as art, lart, ii and 2. */
function searchable(text: string): string[] {
  const all = [...plainWords(text), ...plainWords(withoutApostrophes(text))];
  return [...all, ...all.flatMap((word) => NUMERALS.get(word) ?? [])];
}

/** "101-SN1-RE" from each of its parts on: 101sn1re, sn1re, re. */
function codeWords(code: string): string[] {
  const parts = plainWords(code);
  return parts.map((_, i) => parts.slice(i).join(''));
}

/**
 * Looks courses up by name, number or the title of a section. Never by teacher:
 * this is for finding your class, not a person.
 */
export function courseSearch(list: CourseList): (typed: string) => Found[] {
  const index = list.courses.map((course) => {
    const titles = new Map<string, Section[]>();
    for (const section of course.sections) if (section.title) titles.set(section.title, [...(titles.get(section.title) ?? []), section]);
    return {
      course,
      code: plainCode(course.code),
      name: plainWords(course.name).join(' '),
      own: searchable(course.name),
      subject: SUBJECTS[course.code.slice(0, 3)] ?? [],
      numbers: codeWords(course.code),
      titles: [...titles].map(([title, sections]) => ({ title, sections, words: searchable(title) })),
    };
  });

  return (typed) => {
    const asked = plainWords(withoutApostrophes(typed));
    if (asked.join('').length < 2) return [];

    const found: (Found & { rank: number })[] = [];
    for (const { course, code, name, own, subject, numbers, titles } of index) {
      // One character is never a number: the 2 in "calculus 2" is not the one in 201-SN2.
      const among = (known: readonly string[]) =>
        asked.every((word) => known.some((k) => k.startsWith(word)) || (word.length > 1 && numbers.some((n) => n.startsWith(word))));
      const rank = code.startsWith(asked.join('')) ? 0 : name.startsWith(asked.join(' ')) ? 1 : among(own) ? 2 : among([...own, ...subject]) ? 3 : null;
      if (rank !== null) found.push({ course, title: null, sections: course.sections, rank });
      else for (const t of titles) if (among([...t.words, ...own, ...subject])) found.push({ course, title: t.title, sections: t.sections, rank: 4 });
    }
    const label = (f: Found) => f.title ?? f.course.name;
    return found
      .sort((a, b) => a.rank - b.rank || label(a).localeCompare(label(b)) || a.course.code.localeCompare(b.course.code))
      .map(({ course, title, sections }) => ({ course, title, sections }));
  };
}

/** "00012" from its first zero on, or from the 1, or as "012". */
function isNumber(id: string, typed: string): boolean {
  const plain = plainSection(id);
  return id.startsWith(typed) || plain.startsWith(typed) || plain === plainSection(typed);
}

/** The sections of one course by number or by title. Gym has 71 of them. */
export function narrowSections(sections: readonly Section[], typed: string): Section[] {
  const asked = plainWords(withoutApostrophes(typed));
  return sections.filter((section) => {
    const title = searchable(section.title ?? '');
    return asked.every((word) => isNumber(section.id, word) || title.some((known) => known.startsWith(word)));
  });
}

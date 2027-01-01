// src/domain/repairFromList.ts
//
// The screenshot reader loses the end of a long name and misses a small room
// number. The college's course list has both. This fills in what is missing and
// never argues with the picture, which is newer than the list: a time, a room or
// a teacher that was read stays, and where the two differ the student is told.
import { classNameOf, findSection, plainWords, timesOf, type Course, type CourseList, type Meeting, type Section } from './courseList';
import { termName } from './omnivoxSchedule';
import type { ExtractedClass } from './types';

/** With what the reader takes for one another as one: "Calculus II" can come out as "Calculus 11". */
const plain = (text: string) => plainWords(text).join('').replace(/[il]/g, '1').replace(/o/g, '0');

/** The first of `full` that starts with what was read, in the list's own spelling. */
const finished = (read: string, full: readonly string[]) => full.find((text) => plain(text).startsWith(plain(read))) ?? read;

/** Each teacher who was read, finished. The list can know more of them, who are not in the picture. */
function teacherOf(read: string | null, listed: string | undefined): string | null {
  if (!read || !listed) return read ?? listed ?? null;
  const names = listed.split(', ');
  const seen = read.split(',').map((name) => name.trim()).filter(Boolean);
  return seen.every((name, i) => names[i] && plain(names[i]).startsWith(plain(name))) ? names.slice(0, seen.length).join(', ') : read;
}

/** What all of them have, if it is one and the same. */
function shared(meetings: readonly Meeting[], field: 'room' | 'teacher'): string | undefined {
  return meetings.every((m) => m[field] === meetings[0][field]) ? meetings[0][field] : undefined;
}

/**
 * Only when every day of it starts when the list says. Section numbers are used
 * again each semester, so a picture of another one can match the wrong class.
 */
function repaired(one: ExtractedClass, course: Course, section: Section): ExtractedClass {
  const meetings = one.days.flatMap((day) => section.meetings.find((m) => m.day === day && m.start === one.startMinute) ?? []);
  if (meetings.length === 0 || meetings.length < one.days.length) return one;
  const own = classNameOf(course, section);
  return {
    ...one,
    // A name that could not be read comes as the number of the course.
    name: plain(one.name) === plain(course.code) ? own : finished(one.name, [own, course.name]),
    instructor: teacherOf(one.instructor, shared(meetings, 'teacher')),
    room: one.room ?? shared(meetings, 'room') ?? null,
    courseCode: course.code,
    section: section.id,
  };
}

const slot = (day: number, start: number, end: number) => `${day} ${start} ${end}`;

export function repairFromList(read: readonly ExtractedClass[], list: CourseList): { classes: ExtractedClass[]; warnings: string[] } {
  const bySection = new Map<Section, ExtractedClass[]>();
  const classes = read.map((one) => {
    const found = findSection(list, one.courseCode, one.section);
    if (!found || found.section.meetings.length === 0) return one;
    const better = repaired(one, found.course, found.section);
    bySection.set(found.section, [...(bySection.get(found.section) ?? []), better]);
    return better;
  });

  const differ: { says: string; wrong: boolean }[] = [];
  for (const [section, mine] of bySection) {
    const listed = section.meetings.map((m) => slot(m.day, m.start, m.end));
    const seen = mine.flatMap((c) => c.days.map((day) => slot(day, c.startMinute, c.endMinute)));
    const wrong = seen.some((s) => !listed.includes(s));
    if (!wrong && listed.every((s) => seen.includes(s))) continue;
    const times = timesOf(section.meetings);
    const last = times.pop();
    differ.push({ says: `“${mine[0].name}” is ${times.length > 0 ? `${times.join(', ')} and ` : ''}${last} in the course list. Check its times.`, wrong });
  }
  const wrong = differ.filter((d) => d.wrong).length;
  if (wrong > 1 && wrong > bySection.size / 2) {
    return { classes, warnings: [`Most of these times are not the ones in the course list for ${termName(list.term)}. Is this the right schedule?`] };
  }
  return { classes, warnings: differ.map((d) => d.says) };
}

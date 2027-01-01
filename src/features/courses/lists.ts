// src/features/courses/lists.ts
//
// The course lists that come with the app: one file a college and semester, in
// lists/, made by scripts/course-list.mjs. Adding a file there is all it takes.
// A list is fetched from our own address when a student needs it, and looked
// through on their device, so nobody learns what they look for.
import { readCourseList, type CourseList } from '@/domain/courseList';

export interface ShippedList {
  school: string;
  /** "20271" */
  term: string;
  address: string;
}

const files = import.meta.glob<string>('./lists/*.json', { query: '?url', import: 'default', eager: true });

export const COURSE_LISTS: readonly ShippedList[] = Object.entries(files).map(([file, address]) => {
  const name = file.slice('./lists/'.length, -'.json'.length);
  const dash = name.lastIndexOf('-');
  return { school: name.slice(0, dash), term: name.slice(dash + 1), address };
});

const loading = new Map<string, Promise<CourseList>>();

/** Fetched once, and kept until the app is closed. One that did not arrive is asked for again. */
export function loadCourseList({ school, term, address }: ShippedList): Promise<CourseList> {
  let list = loading.get(address);
  if (!list) {
    list = fetch(address).then(async (answer) => {
      const read = answer.ok ? readCourseList(await answer.json(), school, term) : null;
      if (!read) throw new Error(`${address} is not a course list`);
      return read;
    });
    list.catch(() => loading.delete(address));
    loading.set(address, list);
  }
  return list;
}

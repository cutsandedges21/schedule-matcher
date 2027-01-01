// src/features/courses/__tests__/lists.test.ts
//
// What ships in lists/, checked once a semester here and not on every phone.
// The last three are about loading one.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { plainCode, plainSection } from '@/domain/text';
import { courseSearch, readCourseList, sectionClasses, type CourseList } from '@/domain/courseList';
import { extractedClassSchema } from '@/domain/schema';
import { isDateKey } from '@/domain/zonedTime';
import { COURSE_LISTS, loadCourseList } from '../lists';

const folder = fileURLToPath(new URL('../lists', import.meta.url));
const files = readdirSync(folder);

function shipped(file: string) {
  const [, school, term] = /^([a-z-]+)-(\d{5})\.json$/.exec(file)!;
  return { term, list: readCourseList(JSON.parse(readFileSync(`${folder}/${file}`, 'utf8')), school, term)! };
}

describe('the lists that ship', () => {
  it('are all known to the app, by college and semester', () => {
    expect(files.length).toBeGreaterThan(0);
    expect(COURSE_LISTS.map((list) => `${list.school}-${list.term}.json`).sort()).toEqual([...files].sort());
    for (const list of COURSE_LISTS) expect(list.address).toContain(`${list.school}-${list.term}`);
  });

  it.each(files)('%s has nothing in it that a schedule could not hold', (file) => {
    const { term, list } = shipped(file);
    expect(['vanier', 'dawson']).toContain(list.school);
    expect(Object.keys(list).sort()).toEqual(['courses', 'school', 'term']);

    const codes = list.courses.map((course) => plainCode(course.code));
    expect(new Set(codes).size).toBe(codes.length);
    const wrong: string[] = [];
    for (const course of list.courses) {
      const numbers = course.sections.map((section) => plainSection(section.id));
      if (!course.name.trim() || numbers.length === 0 || new Set(numbers).size !== numbers.length) wrong.push(course.code);
      for (const section of course.sections) {
        const good =
          sectionClasses(course, section).every((one) => extractedClassSchema.safeParse(one).success) &&
          (!section.only || (section.only.every(isDateKey) && section.only[0] < section.only[1] && section.only[0].startsWith(term.slice(0, 4))));
        if (!good) wrong.push(`${course.code} ${section.id}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it.each(files)('every course in %s is found by its number and by its name', (file) => {
    const { list } = shipped(file);
    const search = courseSearch(list);
    const finds = (course: CourseList['courses'][number], typed: string) => search(typed).some((found) => found.course === course);
    expect(list.courses.filter((course) => !finds(course, course.code) || !finds(course, course.name)).map((course) => course.code)).toEqual([]);
  });
});

describe('loadCourseList', () => {
  const file = { school: 'dawson', term: '20271', address: '/made-up.json' };
  const list: CourseList = {
    school: 'dawson', term: '20271',
    courses: [{ code: '101-SN1-RE', name: 'Marine Biology', sections: [{ id: '00001', meetings: [] }] }],
  };
  const answer = vi.fn();
  beforeEach(() => void vi.stubGlobal('fetch', answer.mockReset()));
  afterEach(() => void vi.unstubAllGlobals());

  it('asks for a list once, however often it is needed', async () => {
    answer.mockResolvedValue(new Response(JSON.stringify(list)));
    expect(await loadCourseList(file)).toEqual(list);
    expect(await loadCourseList(file)).toEqual(list);
    expect(answer.mock.calls).toEqual([['/made-up.json']]);
  });

  it('asks again after it did not arrive', async () => {
    const other = { ...file, address: '/made-up-too.json' };
    answer.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(loadCourseList(other)).rejects.toThrow();
    answer.mockResolvedValue(new Response(JSON.stringify(list)));
    expect(await loadCourseList(other)).toEqual(list);
  });

  it('does not take the home page, an error or another list for the one it asked for', async () => {
    const answers = [
      new Response('<!doctype html><title>Schedule Matcher</title>'),
      new Response(JSON.stringify(list), { status: 404 }),
      new Response(JSON.stringify({ ...list, term: '20263' })),
    ];
    for (const [i, one] of answers.entries()) {
      answer.mockResolvedValue(one);
      await expect(loadCourseList({ ...file, address: `/wrong-${i}.json` })).rejects.toThrow();
    }
  });
});

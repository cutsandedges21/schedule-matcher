// scripts/course-list.mjs
//
// Makes the app's course list out of a college's file, once a semester:
//
//   node scripts/course-list.mjs dawson 20271 path/to/dawson.json
//   node scripts/course-list.mjs vanier 20271 path/to/vanier.json
//
// "Course lists" in README.md has the steps.
import { readFileSync, writeFileSync } from 'node:fs';
import { convertCourseList, fileText } from './convertCourseList.ts';

const [school, term, from] = process.argv.slice(2);
if (!from) {
  console.error('node scripts/course-list.mjs <vanier or dawson> <term, like 20271> <file>');
  process.exit(1);
}
try {
  const { list, counts } = convertCourseList(school, term, JSON.parse(readFileSync(from, 'utf8')));
  const file = `src/features/courses/lists/${school}-${term}.json`;
  writeFileSync(new URL(`../${file}`, import.meta.url), fileText(list));
  console.log(`Wrote ${file}`);
  console.log(`${counts.courses} courses, ${counts.sections} sections, ${counts.meetings} weekly meetings`);
  console.log(`${counts.withoutTimes} sections without weekly times, ${counts.partOfTerm} for part of the semester`);
  if (school === 'vanier') console.log('Vanier’s file does not say which semester it is. Be sure before you ship it.');
} catch (error) {
  console.error(`Nothing was written. ${error.message}`);
  process.exit(1);
}

// src/features/calendar/__tests__/collegeItems.test.ts
import { expect, it } from 'vitest';
import type { CourseworkItem } from '@/domain/coursework';
import type { CollegeDate } from '@/domain/schoolCalendar';
import { TIME_ZONE } from '@/domain/zonedTime';
import { collegeItems, isOn, notSaidTwice, planMarks } from '../agenda';

const date = (title: string, firstDay: string, lastDay = firstDay, over: Partial<CollegeDate> = {}): CollegeDate => ({
  title, firstDay, lastDay, note: null, exams: false, ...over,
});
const WITHDRAW = date('Last day to withdraw', '2027-02-12', undefined, { note: 'From a course or the college' });
const CHANGE = date('Preference course change', '2027-01-19', '2027-01-25');
const EXAMS = date('Final exams', '2027-05-19', '2027-05-21', { exams: true });
const items = (...dates: CollegeDate[]) => collegeItems(dates, 'Dawson College', TIME_ZONE);

it('says what a date is for, when it runs, and whose it is', () => {
  expect(items(WITHDRAW, CHANGE, EXAMS).map((i) => [i.title, i.when, i.detail])).toEqual([
    ['Last day to withdraw', '', 'From a course or the college'],
    ['Preference course change', 'Until Mon, Jan 25', 'Dawson College'],
    ['Final exams', 'Until Fri, May 21', 'Dawson College'],
  ]);
});

it('colours every exam day, but only the last day of any other stretch', () => {
  expect([...planMarks(items(EXAMS), TIME_ZONE).keys()]).toEqual(['2027-05-19', '2027-05-20', '2027-05-21']);
  expect([...planMarks(items(CHANGE), TIME_ZONE).keys()]).toEqual(['2027-01-25']);
  const marks = planMarks(items(EXAMS, WITHDRAW), TIME_ZONE);
  expect(marks.get('2027-02-12')).toMatchObject({ spoken: 'Last day to withdraw' });
  expect(marks.get('2027-05-19')!.fill).not.toBe(marks.get('2027-02-12')!.fill);
});

it('is there on every day it runs, and is not over before the last one is', () => {
  const [change] = items(CHANGE);
  const on = ['2027-01-18', '2027-01-19', '2027-01-22', '2027-01-25', '2027-01-26'].filter((d) => isOn(change, d, TIME_ZONE));
  expect(on).toEqual(['2027-01-19', '2027-01-22', '2027-01-25']);
  expect(change.end).toBe(Date.parse('2027-01-26T05:00:00Z'));
});

it('takes Omnivox’s word only for the days the college’s own list leaves out', () => {
  const line = (title: string, kind: CourseworkItem['kind'], day: string): CourseworkItem => ({
    id: title, kind, title, courseName: null, courseCode: null, section: null, dueAt: Date.parse(`${day}T05:00:00Z`), allDay: true, doneAt: null,
  });
  const kept = notSaidTwice(
    [
      line('College withdrawal deadline', 'calendar', '2027-02-12'),
      line('Course change begins', 'calendar', '2027-01-19'),
      line('Pedagogical day', 'calendar', '2027-01-21'),
      line('Midpoint of semester', 'calendar', '2027-03-15'),
      line('Quiz', 'test', '2027-02-12'),
    ],
    [WITHDRAW, CHANGE],
    TIME_ZONE
  );
  expect(kept.map((i) => i.title)).toEqual(['Pedagogical day', 'Midpoint of semester', 'Quiz']);
});

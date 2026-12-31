// src/features/calendar/__tests__/dueItems.test.ts
import { expect, it } from 'vitest';
import type { CourseworkItem } from '@/domain/coursework';
import type { ClassMeeting } from '@/domain/types';
import { epochToZoned } from '@/domain/zonedTime';
import { dueItems, planMarks } from '../agenda';

const ZONE = 'America/Toronto';
const calculus: ClassMeeting = { id: 'c', name: 'Calculus 2', instructor: null, room: null, courseCode: '201-NYB-RE', section: '1', days: [1], startMinute: 600, endMinute: 700, color: 'rose' };
const item = (title: string, due: string, over: Partial<CourseworkItem> = {}): CourseworkItem => ({
  id: title, kind: 'test', title, courseName: 'CALCULUS II', courseCode: '201NYBRE', section: '1', dueAt: Date.parse(due), allDay: false, doneAt: null, ...over,
});
const FROM = Date.parse('2027-02-01T05:00:00Z');
const TO = Date.parse('2027-03-01T05:00:00Z');
const plain = { courseName: null, courseCode: null, section: null };

it('puts tests, due dates and college dates on the calendar, and leaves clubs out', () => {
  const items = dueItems(
    [
      item('Quiz', '2027-02-10T15:30:00Z'),
      item('Essay', '2027-02-12T04:59:00Z', { kind: 'assignment' }),
      item('Lab', '2027-02-13T04:59:00Z', { kind: 'assignment', doneAt: 1 }),
      item('Last day to drop', '2027-02-15T05:00:00Z', { kind: 'calendar', allDay: true, ...plain }),
      item('Movie night', '2027-02-16T23:00:00Z', { kind: 'event', ...plain }),
      item('Next month', '2027-03-01T05:00:00Z'),
    ],
    [calculus], FROM, TO, ZONE,
  );
  expect(items.map((i) => [i.title, i.when, i.detail, i.badge?.text])).toEqual([
    ['Quiz', '10:30 AM', 'Calculus 2', 'Test'],
    ['Essay', 'Due 11:59 PM', 'Calculus 2', 'Due'],
    ['Lab', 'Due 11:59 PM', 'Calculus 2', 'Done'],
    ['Last day to drop', 'All day', 'Academic calendar', undefined],
  ]);
  expect([...planMarks(items, ZONE).keys()]).toEqual(['2027-02-10', '2027-02-11', '2027-02-12', '2027-02-15']);
});

it('keeps a whole day on its own date, whatever clock the student is on', () => {
  const [day] = dueItems([item('Test', '2027-02-15T05:00:00Z', { allDay: true })], [], FROM, TO, 'America/Vancouver');
  expect(epochToZoned(day.start, 'America/Vancouver')).toMatchObject({ date: '2027-02-15', minute: 0 });
  expect(day.end - day.start).toBe(86_400_000);
});

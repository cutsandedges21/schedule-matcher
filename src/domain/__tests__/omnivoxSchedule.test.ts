// src/domain/__tests__/omnivoxSchedule.test.ts
import { describe, expect, it } from 'vitest';
import { isNews, readFound, termCode, termName, toCheck } from '../omnivoxSchedule';
import type { ClassMeeting, ExtractedClass } from '../types';

const lesson = (over: Partial<ExtractedClass> = {}): ExtractedClass => ({
  name: 'CALCULUS I', instructor: 'Made Up', room: 'D-210', courseCode: '201-SN2-RE', section: '00003', days: [1], startMinute: 480, endMinute: 600, ...over,
});
const mine = (over: Partial<ExtractedClass> = {}): ClassMeeting => ({ ...lesson(over), id: JSON.stringify(over), color: 'rose' });
const found = (...classes: ExtractedClass[]) => ({ term: '20271', missed: 0, classes });

describe('the schedule Omnivox has', () => {
  it('is read with the same class on two days as one, and what makes no sense counted', () => {
    const read = readFound({ term: '20271', missed: 1, classes: [lesson(), lesson({ days: [3] }), { name: 'No times' }] });
    expect(read).toEqual({ term: '20271', missed: 2, classes: [lesson({ days: [1, 3] })] });
    for (const nothing of [null, undefined, {}, { term: '20271', classes: [] }, { term: 1, classes: [lesson()] }, { term: '20271', classes: [{}] }]) expect(readFound(nothing)).toBeNull();
    expect(['20271', '20272', '20263'].map(termName)).toEqual(['Winter 2027', 'Summer 2027', 'Fall 2026']);
  });

  it('has a term the calendar knows by name', () => {
    expect(['Winter 2027', 'Summer 2027', 'Fall 2026'].map(termCode)).toEqual(['20271', '20272', '20263']);
    for (const name of ['New', 'Winter', 'Spring 2027', 'Winter 2027 (evening)', '']) expect(termCode(name)).toBeNull();
  });

  it('keeps the student’s own name for a class and what they added by hand, and drops last term', () => {
    const own = [
      mine({ name: 'Calc with Sam', courseCode: '201SN2RE' }),
      mine({ name: 'Gym', courseCode: null, section: null, days: [5] }),
      mine({ name: 'Old chemistry', courseCode: '202-NYA-05' }),
    ];
    expect(toCheck(found(lesson()), own).map((c) => c.name)).toEqual(['Calc with Sam', 'Gym']);
  });

  it('is news only when it says something else', () => {
    const same = [mine({ name: 'Calc', room: 'Classroom D-210', instructor: null })];
    expect(isNews(found(lesson()), same)).toBe(false);
    // Grouped another way, the same week.
    expect(isNews(found(lesson({ days: [1, 3] })), [mine(), mine({ days: [3] })])).toBe(false);
    for (const change of [{ room: 'A-1' }, { days: [2] }, { endMinute: 610 }]) expect(isNews(found(lesson(change)), same)).toBe(true);
    expect(isNews(found(lesson()), [])).toBe(true);
    expect(isNews(found(lesson()), [...same, mine({ name: 'Dropped', courseCode: '345-101-MQ', days: [4] })])).toBe(true);
  });
});

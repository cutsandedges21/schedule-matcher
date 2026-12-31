// src/domain/__tests__/coursework.test.ts
import { describe, expect, it } from 'vitest';
import { PREVIOUS_DAYS, UPDATE_EVERY_DAYS, byWeek, categoryOf, classOf, daysToUpdate, dueDate, dueLabel, finished, isDueSoon, previous, shown, upcoming, type CourseworkItem } from '../coursework';
import { colorForClass } from '../color';
import type { ClassMeeting } from '../types';
import { zonedToEpoch } from '../zonedTime';

const ZONE = 'America/Toronto';
const at = (date: string, hour = 0, minute = 0, zone = ZONE) => zonedToEpoch(date, hour * 60 + minute, zone);
const item = (over: Partial<CourseworkItem> = {}): CourseworkItem => ({
  id: 'a',
  kind: 'test',
  title: 'Test 1',
  courseName: 'Calculus II',
  courseCode: '201NYBRE',
  section: '00001',
  dueAt: at('2027-02-18', 10),
  allDay: false,
  doneAt: null,
  ...over,
});
const meeting = (over: Partial<ClassMeeting>): ClassMeeting => ({
  id: 'c', name: 'Calculus 2', instructor: null, room: null, courseCode: '201-NYB-RE', section: '1',
  days: [1], startMinute: 600, endMinute: 700, color: 'rose', ...over,
});

describe('classOf', () => {
  it('matches a code whatever its punctuation, case or leading zeros', () => {
    expect(classOf(item(), [meeting({ name: 'English', courseCode: '603-101-MQ' }), meeting({})])).toEqual({ name: 'Calculus 2', color: 'rose' });
    expect(classOf(item({ courseCode: '201-nyb-re' }), [meeting({ courseCode: '201NYBRE' })]).name).toBe('Calculus 2');
  });

  it('prefers the same section, and takes the course when the section is unknown', () => {
    const classes = [meeting({ name: 'Lecture', section: '00002' }), meeting({ name: 'Lab', section: '00001' })];
    expect(classOf(item(), classes).name).toBe('Lab');
    expect(classOf(item({ section: null }), classes).name).toBe('Lecture');
  });

  it('falls back to the name when there is no code on either side', () => {
    const named = meeting({ name: 'CALCULUS-II', courseCode: null });
    expect(classOf(item({ courseCode: null }), [named]).color).toBe('rose');
    expect(classOf(item(), [named]).color).toBe('rose');
    // Same name, but the codes say they are different courses.
    const own = colorForClass('Calculus II');
    const color = own === 'rose' ? 'sky' : 'rose';
    expect(classOf(item({ courseCode: '999' }), [meeting({ name: 'Calculus II', color })]).color).toBe(own);
  });

  it('uses Omnivox’s name when the class is not on the schedule', () => {
    expect(classOf(item(), []).name).toBe('Calculus II');
    expect(classOf(item({ courseName: null }), []).name).toBe('201NYBRE');
    expect(classOf(item({ courseName: null, courseCode: null }), []).name).toBe('Class');
  });

  it('never takes a community for a class, not even one of the same name', () => {
    const club = item({ kind: 'event', courseName: 'Film', courseCode: null, section: null });
    expect(classOf(club, [meeting({ name: 'Film', courseCode: null })])).toEqual({ name: 'Film', color: null });
    expect(classOf({ ...club, courseName: null }, []).name).toBe('Community');
  });
});

describe('dueLabel', () => {
  const label = (dueAt: number, now: number, over: Partial<CourseworkItem> = {}, zone = ZONE) => dueLabel(item({ dueAt, ...over }), now, zone);

  it('counts calendar days, not blocks of 24 hours', () => {
    const lateEvening = at('2027-02-17', 23, 59);
    expect(label(at('2027-02-18', 0, 5), lateEvening)).toBe('Tomorrow');
    expect(label(at('2027-02-17', 23, 59), at('2027-02-17', 0))).toBe('Today');
    expect(label(at('2027-02-19', 8), lateEvening)).toBe('in 2 days');
  });

  it('counts to 14 at most, then says the month', () => {
    const now = at('2027-02-10', 9);
    expect(label(at('2027-02-18', 0), now)).toBe('in 8 days');
    expect(label(at('2027-02-24', 0), now)).toBe('in 14 days');
    expect(label(at('2027-02-25', 0), now)).toBe('Feb');
    expect(label(at('2027-05-12', 0), now)).toBe('May');
    expect(label(at('2027-02-09', 23, 59), now)).toBe('Yesterday');
    expect(label(at('2027-01-27', 8), now)).toBe('14 days ago');
    expect(label(at('2027-01-26', 8), now)).toBe('Jan');
  });

  it('is not thrown off by the clocks changing in March', () => {
    // 2027-03-14 has 23 hours in Montreal.
    expect(label(at('2027-03-15', 0), at('2027-03-13', 23, 30))).toBe('in 2 days');
    expect(label(at('2027-03-15', 0), at('2027-03-14', 0))).toBe('Tomorrow');
  });

  it('never gives an all-day test hours, and keeps its day when travelling', () => {
    const allDay = { allDay: true };
    expect(label(at('2027-02-18'), at('2027-02-17', 15), allDay)).toBe('Tomorrow');
    expect(label(at('2027-02-18'), at('2027-02-18', 15), allDay)).toBe('Today');
    const vancouver = 'America/Vancouver';
    expect(dueDate(item({ dueAt: at('2027-02-18'), allDay: true }), vancouver)).toBe('2027-02-18');
    expect(dueDate(item({ dueAt: at('2027-02-18') }), vancouver)).toBe('2027-02-17');
  });

  it('knows what is soon', () => {
    const now = at('2027-02-17', 9);
    expect([17, 18, 19].map((d) => isDueSoon(item({ dueAt: at(`2027-02-${d}`, 12) }), now, ZONE))).toEqual([true, true, false]);
  });
});

describe('upcoming', () => {
  it('leaves out what is done or past, and sorts by date', () => {
    const now = at('2027-02-18', 10);
    const list = [
      item({ id: 'later', dueAt: at('2027-02-20') }),
      item({ id: 'past', dueAt: at('2027-02-18', 9, 59) }),
      item({ id: 'done', dueAt: at('2027-02-19'), doneAt: now }),
      item({ id: 'now', dueAt: now }),
    ];
    expect(upcoming(list, now, ZONE).map((i) => i.id)).toEqual(['now', 'later']);
    expect(finished(list, now, ZONE).map((i) => i.id)).toEqual(['done']);
  });

  it('keeps an all-day test until its day is over', () => {
    const test = item({ dueAt: at('2027-02-18'), allDay: true });
    expect(upcoming([test], at('2027-02-18', 23, 59), ZONE)).toHaveLength(1);
    expect(upcoming([test], at('2027-02-19', 0), ZONE)).toHaveLength(0);
  });
});

describe('previous', () => {
  const now = at('2027-02-18', 10);
  const ids = (list: CourseworkItem[], zone = ZONE) => previous(list, now, zone).map((i) => i.id);

  it('is what is over, ticked or not, by date, and takes over from Done', () => {
    const list = [
      item({ id: 'an hour ago', dueAt: at('2027-02-18', 9) }),
      item({ id: 'ticked', dueAt: at('2027-02-16'), doneAt: at('2027-02-10') }),
      item({ id: 'ahead', dueAt: at('2027-02-18', 11) }),
      item({ id: 'all day today', dueAt: at('2027-02-18'), allDay: true }),
    ];
    expect(ids(list)).toEqual(['ticked', 'an hour ago']);
    expect(finished(list, now, ZONE)).toEqual([]);
  });

  it('goes back two weeks, by calendar day', () => {
    expect(PREVIOUS_DAYS).toBe(14);
    const list = [item({ id: 'first', dueAt: at('2027-02-04', 0, 1) }), item({ id: 'too old', dueAt: at('2027-02-03', 23, 59) })];
    expect(ids(list)).toEqual(['first']);
  });
});

describe('byWeek', () => {
  it('ends the week on Sunday night, and leaves out empty groups', () => {
    const now = at('2027-02-17', 9);
    const on = (date: string, hour = 12, minute = 0) => item({ id: date, dueAt: at(date, hour, minute) });
    const groups = byWeek([on('2027-02-17'), on('2027-02-21', 23, 59), on('2027-02-22', 0), on('2027-02-28', 23, 59), on('2027-03-01', 0)], now, ZONE);
    expect(groups.map((g) => [g.title, g.items.map((i) => i.id)])).toEqual([
      ['This week', ['2027-02-17', '2027-02-21']],
      ['Next week', ['2027-02-22', '2027-02-28']],
      ['Later', ['2027-03-01']],
    ]);
    expect(byWeek([on('2027-03-01')], now, ZONE).map((g) => g.title)).toEqual(['Later']);
  });
});

describe('daysToUpdate', () => {
  it('counts down from the last update to 0 and stays there', () => {
    const now = at('2027-02-17', 9);
    const HOUR = 3_600_000;
    const left = (hoursAgo: number) => daysToUpdate({ status: 'ok', lastOkAt: now - hoursAgo * HOUR, hidden: [] }, now);
    // A phone whose clock runs behind does not get an extra day.
    expect([-1, 0, 23, 25, 6 * 24 + 1, 7 * 24 - 1, 7 * 24, 60 * 24].map(left)).toEqual([UPDATE_EVERY_DAYS, UPDATE_EVERY_DAYS, 7, 6, 1, 1, 0, 0]);
    expect(daysToUpdate({ status: 'ok', lastOkAt: null, hidden: [] }, now)).toBeNull();
  });
});

describe('what to show', () => {
  const named = (title: string, kind: CourseworkItem['kind'] = 'test'): CourseworkItem => ({ id: title, kind, title, courseName: null, courseCode: null, section: null, dueAt: 0, allDay: false, doneAt: null });

  it('knows homework by its name, however the teacher posted it', () => {
    for (const title of ['WeBWorK 10', 'Webwork: limits', 'Web Work 3', 'Homework 2', 'Devoir 4']) {
      expect([categoryOf(named(title)), categoryOf(named(title, 'assignment'))]).toEqual(['homework', 'homework']);
    }
    expect(['Quiz', 'Web design', 'Workshop'].map((t) => categoryOf(named(t)))).toEqual(['test', 'test', 'test']);
    // A club that helps with homework is still a club.
    expect(categoryOf(named('Homework help', 'event'))).toBe('event');
  });

  it('sorts tests and assignments by name when the name is clear', () => {
    const both = (title: string) => [categoryOf(named(title)), categoryOf(named(title, 'assignment'))];
    for (const title of ['Final', 'LIA', 'Final project', 'Final Exam', 'Mid-term 1', 'Quiz 3', 'Examen 2']) expect(both(title)).toEqual(['test', 'test']);
    for (const title of ['Group Work', 'Group project 2', 'Teamwork']) expect(both(title)).toEqual(['assignment', 'assignment']);
    // "Project" and "essay" can be either. The words around them tell.
    for (const title of ['Final essay', 'LIA project', 'In-class essay', 'Essay (in class)', 'Quiz: review of chapter 3']) expect(both(title)).toEqual(['test', 'test']);
    for (const title of ['Final essay outline', 'LIA project proposal', 'Final draft', 'Essay: final version', 'Practice test', 'Exam review', 'Rough draft of the final project']) expect(both(title)).toEqual(['assignment', 'assignment']);
    // Names that say neither, or both, stay how the teacher posted them.
    for (const title of ['Finalize your topic', 'Essay 2', 'Project', 'Latest news', 'Group work: final']) expect(both(title)).toEqual(['test', 'assignment']);
    expect(both('Final WeBWorK')).toEqual(['homework', 'homework']);
    expect(categoryOf(named('Final party', 'event'))).toBe('event');
  });

  it('leaves out what is hidden and nothing else', () => {
    const all = [named('Quiz'), named('WeBWorK 1'), named('Essay', 'assignment'), named('Bracelets', 'event'), named('Reading week', 'calendar')];
    expect(shown(all, []).length).toBe(5);
    expect(shown(all, ['homework', 'event']).map((i) => i.title)).toEqual(['Quiz', 'Essay', 'Reading week']);
  });
});

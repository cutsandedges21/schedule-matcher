import { describe, expect, it } from 'vitest';
import { classItems, dayStatus, type DayItem } from '../today';
import type { ClassMeeting } from '../types';

function meeting(over: Partial<ClassMeeting> = {}): ClassMeeting {
  return {
    id: 'c1',
    name: 'Calculus 2',
    instructor: null,
    room: 'D-205',
    courseCode: null,
    section: null,
    days: [1, 3],
    startMinute: 600,
    endMinute: 720,
    color: 'indigo',
    ...over,
  };
}

function item(startMinute: number, endMinute: number, title = 'x'): DayItem {
  return { key: `${title}-${startMinute}`, kind: 'class', title, where: null, startMinute, endMinute, color: null, href: null };
}

describe('classItems', () => {
  it('keeps the classes of that weekday', () => {
    expect(classItems([meeting()], 1, null).map((i) => i.title)).toEqual(['Calculus 2']);
    expect(classItems([meeting()], 2, null)).toEqual([]);
  });

  it('has nothing on a day off', () => {
    expect(classItems([meeting()], 1, { date: '2027-03-08', weekday: null, reason: 'Study break' })).toEqual([]);
  });

  it('runs the other weekday on a swapped day', () => {
    const thursdayAsMonday = { date: '2027-03-25', weekday: 1, reason: 'Monday schedule' };
    expect(classItems([meeting()], 4, thursdayAsMonday)).toHaveLength(1);
  });
});

describe('dayStatus', () => {
  it('is free until the next thing', () => {
    const status = dayStatus([item(870, 990, 'later'), item(510, 660, 'earlier')], 740);
    expect(status).toEqual({ kind: 'free', next: expect.objectContaining({ title: 'later' }), started: true });
  });

  it('has no next once the day is over, and says something was on', () => {
    expect(dayStatus([item(510, 660)], 700)).toEqual({ kind: 'free', next: null, started: true });
  });

  it('tells an empty day from a finished one', () => {
    expect(dayStatus([], 700)).toEqual({ kind: 'free', next: null, started: false });
  });

  it('is busy from the first minute and free again on the last', () => {
    expect(dayStatus([item(600, 720)], 600).kind).toBe('busy');
    expect(dayStatus([item(600, 720)], 719).kind).toBe('busy');
    expect(dayStatus([item(600, 720)], 720).kind).toBe('free');
  });

  it('runs through back-to-back and overlapping things', () => {
    const status = dayStatus([item(600, 720, 'a'), item(720, 780, 'b'), item(765, 800, 'c'), item(830, 860, 'd')], 610);
    expect(status).toMatchObject({ kind: 'busy', until: 800, item: { title: 'a' } });
  });
});

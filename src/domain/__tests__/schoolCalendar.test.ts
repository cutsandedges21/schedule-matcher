import { describe, expect, it } from 'vitest';
import { currentOrNextTerm, groupClassDays, schoolDayFor } from '../schoolCalendar';
import { memberBusy, DEFAULT_PREFERENCES, type MemberAvailability } from '../availability';
import { zonedToEpoch } from '../zonedTime';

const fall = { name: 'Fall 2026', firstDay: '2026-08-20', lastDay: '2026-12-09' };
const winter = { name: 'Winter 2027', firstDay: '2027-01-20', lastDay: '2027-05-17' };

describe('currentOrNextTerm', () => {
  it('is the term under way, then the next one, then nothing', () => {
    expect(currentOrNextTerm([winter, fall], '2026-12-09')).toBe(fall);
    expect(currentOrNextTerm([winter, fall], '2026-12-28')).toBe(winter);
    expect(currentOrNextTerm([winter, fall], '2027-05-18')).toBeNull();
  });
});

describe('schoolDayFor', () => {
  const terms = [
    { firstDay: '2026-08-24', lastDay: '2026-12-10', breakUntil: null, showFrom: null },
    { firstDay: '2027-01-19', lastDay: '2027-05-14', breakUntil: '2027-07-31', showFrom: '2027-01-15' },
  ];

  it('is an ordinary day inside a term', () => {
    expect(schoolDayFor('2027-02-02', terms, null)).toBeNull();
  });

  it('passes on what the college lists for that day', () => {
    const swap = { date: '2027-03-25', weekday: 1, reason: 'Monday schedule' };
    expect(schoolDayFor('2027-03-25', terms, swap)).toBe(swap);
  });

  it('has no classes between two terms, or until a known end of the last break', () => {
    expect(schoolDayFor('2026-12-29', terms, null)?.weekday).toBeNull();
    expect(schoolDayFor('2027-06-15', terms, null)?.weekday).toBeNull();
  });

  it('does not guess past the dates it has', () => {
    expect(schoolDayFor('2027-09-15', terms, null)).toBeNull();
    expect(schoolDayFor('2026-08-01', terms, null)).toBeNull();
    expect(schoolDayFor('2026-12-29', [], null)).toBeNull();
  });
});

describe('groupClassDays', () => {
  it('folds consecutive days with one reason and keeps swaps apart', () => {
    const runs = groupClassDays([
      { date: '2027-03-25', weekday: 5, reason: 'Friday schedule' },
      { date: '2027-03-16', weekday: null, reason: 'Study break' },
      { date: '2027-03-15', weekday: null, reason: 'Study break' },
      { date: '2027-03-26', weekday: null, reason: 'Good Friday' },
    ]);
    expect(runs).toEqual([
      { from: '2027-03-15', to: '2027-03-16', reason: 'Study break', off: true },
      { from: '2027-03-25', to: '2027-03-25', reason: 'Friday schedule', off: false },
      { from: '2027-03-26', to: '2027-03-26', reason: 'Good Friday', off: true },
    ]);
  });
});

describe('memberBusy with class days', () => {
  const zone = 'America/Toronto';
  const at = (date: string, hour: number) => zonedToEpoch(date, hour * 60, zone);
  const student = (classDays: [string, number | null][]): MemberAvailability => ({
    id: 'a', label: '@a', timezone: zone, status: 'shared',
    weekly: [
      { days: [4], startMinute: 600, endMinute: 660 },
      { days: [5], startMinute: 780, endMinute: 840 },
    ],
    blocks: [{ kind: 'busy', start: at('2027-03-18', 18), end: at('2027-03-18', 19) }],
    events: [], preferences: { ...DEFAULT_PREFERENCES }, classDays: new Map(classDays),
  });

  it('drops classes on a day off but keeps everything else', () => {
    const busy = memberBusy(student([['2027-03-18', null]]), at('2027-03-18', 0), at('2027-03-19', 0));
    expect(busy).toEqual([{ start: at('2027-03-18', 18), end: at('2027-03-18', 19) }]);
  });

  it('runs Friday classes on a Thursday that follows the Friday schedule', () => {
    const busy = memberBusy(student([['2027-03-25', 5]]), at('2027-03-25', 0), at('2027-03-26', 0));
    expect(busy).toEqual([{ start: at('2027-03-25', 13), end: at('2027-03-25', 14) }]);
  });
});

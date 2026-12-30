import { describe, expect, it } from 'vitest';
import { buildCalendar, friendDays } from '../classDays';
import { durationsWithin, joinNames, parsePlanParams, planPath, startTimesWithin, timeLeft, upcomingDates } from '../plan';
import { LISTED, TERMS } from './collegeDates';

const window = { start: 14 * 60, end: 15 * 60 + 30 };

describe('fitting a meeting in a window', () => {
  it('offers only lengths that fit', () => {
    expect(durationsWithin(window)).toEqual([30, 45, 60, 90]);
    expect(durationsWithin({ start: 600, end: 630 })).toEqual([30]);
  });

  it('leaves room for the whole meeting', () => {
    expect(startTimesWithin(window, 60)).toEqual([840, 870]);
    expect(startTimesWithin(window, 90)).toEqual([840]);
  });
});

describe('upcomingDates', () => {
  const nothing = { changed: new Set<string>(), until: '2027-12-31' };
  // 2026-12-28 is a Monday.
  it('includes today while the meeting can still start', () => {
    expect(upcomingDates(1, { date: '2026-12-28', minute: 600 }, 840, { ...nothing, count: 2 })).toEqual(['2026-12-28', '2027-01-04']);
  });
  it('skips today once it is too late', () => {
    expect(upcomingDates(1, { date: '2026-12-28', minute: 900 }, 840, { ...nothing, count: 2 })).toEqual(['2027-01-04', '2027-01-11']);
  });
  it('finds a later weekday this week, and wraps to the next', () => {
    expect(upcomingDates(5, { date: '2026-12-28', minute: 0 }, 840, { ...nothing, count: 1 })).toEqual(['2027-01-01']);
    expect(upcomingDates(1, { date: '2026-12-30', minute: 0 }, 840, { ...nothing, count: 1 })).toEqual(['2027-01-04']);
  });

  describe('with a college calendar', () => {
    const calendar = buildCalendar({
      from: '2026-12-15', to: '2027-10-01', viewerSchool: 'vanier', mine: [], terms: TERMS, listed: LISTED,
    });
    /** The dates offered to a group, from a morning in the usual week. */
    const offered = (weekday: number, today: string, schools: (string | null)[]) =>
      upcomingDates(weekday, { date: today, minute: 600 }, 840, {
        changed: new Set(schools.flatMap((s) => friendDays(calendar, s).days.map((d) => d.date))),
        until: calendar.to,
      });

    it('changes nothing in the middle of a term', () => {
      expect(offered(2, '2027-02-02', ['vanier'])).toEqual(['2027-02-02', '2027-02-09', '2027-02-16', '2027-02-23']);
    });
    it('starts after the winter break, once everyone is back', () => {
      expect(offered(2, '2026-12-29', ['vanier'])[0]).toBe('2027-01-19');
      expect(offered(2, '2026-12-29', ['vanier', 'dawson'])[0]).toBe('2027-01-26');
    });
    it('leaves out both study breaks for a group from two colleges', () => {
      expect(offered(3, '2027-03-03', ['vanier'])).toEqual(['2027-03-03', '2027-03-17', '2027-03-24', '2027-03-31']);
      expect(offered(3, '2027-03-03', ['vanier', 'dawson'])).toEqual(['2027-03-03', '2027-03-24', '2027-03-31', '2027-04-07']);
    });
    it('leaves out a day that runs another day’s classes', () => {
      expect(offered(4, '2027-03-22', ['vanier'])[0]).toBe('2027-04-01');
    });
    it('offers nothing it does not know about', () => {
      expect(upcomingDates(2, { date: '2026-12-29', minute: 600 }, 840, { ...nothing, until: '2026-12-31' })).toEqual(['2026-12-29']);
    });
  });
});

describe('timeLeft', () => {
  const now = { date: '2026-12-29', minute: 14 * 60 + 5 };
  it('is the whole window on a later date', () => {
    expect(timeLeft(window, '2026-12-30', now)).toEqual(window);
  });
  it('is what is still to come today', () => {
    expect(timeLeft(window, '2026-12-29', now)).toEqual({ start: 870, end: 930 });
    expect(timeLeft(window, '2026-12-29', { ...now, minute: 870 })).toEqual({ start: 900, end: 930 });
  });
  it('is nothing once too little is left, or on a date gone by', () => {
    expect(timeLeft(window, '2026-12-29', { ...now, minute: 900 })).toBeNull();
    expect(timeLeft(window, '2026-12-28', now)).toBeNull();
  });
});

describe('plan links', () => {
  it('round-trip', () => {
    const plan = { usernames: ['alice', 'bob'], weekday: 3, date: null, window };
    expect(parsePlanParams(new URLSearchParams(planPath(plan).split('?')[1]))).toEqual(plan);
  });
  it('round-trip with the one date they are for', () => {
    // A Tuesday.
    const plan = { usernames: ['alice'], weekday: 2, date: '2026-12-29', window };
    expect(parsePlanParams(new URLSearchParams(planPath(plan).split('?')[1]))).toEqual(plan);
  });
  it.each(['', 'with=alice&day=9&from=600&to=700', 'with=alice&day=2&from=700&to=600', 'with=alice&day=2', 'with=alice&on=soon&from=600&to=700', 'day=2&from=600&to=700'])(
    'rejects %j',
    (query) => expect(parsePlanParams(new URLSearchParams(query))).toBeNull()
  );
});

it('joins names', () => {
  expect(joinNames(['@a'])).toBe('@a');
  expect(joinNames(['@a', '@b', '@c'])).toBe('@a, @b and @c');
});

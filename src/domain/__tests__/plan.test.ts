import { describe, expect, it } from 'vitest';
import { durationsWithin, joinNames, parsePlanParams, planPath, startTimesWithin, upcomingDates } from '../plan';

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
  // 2026-12-28 is a Monday.
  it('includes today while the meeting can still start', () => {
    expect(upcomingDates(1, { date: '2026-12-28', minute: 600 }, 840, 2)).toEqual(['2026-12-28', '2027-01-04']);
  });
  it('skips today once it is too late', () => {
    expect(upcomingDates(1, { date: '2026-12-28', minute: 900 }, 840, 2)).toEqual(['2027-01-04', '2027-01-11']);
  });
  it('finds a later weekday this week, and wraps to the next', () => {
    expect(upcomingDates(5, { date: '2026-12-28', minute: 0 }, 840, 1)).toEqual(['2027-01-01']);
    expect(upcomingDates(1, { date: '2026-12-30', minute: 0 }, 840, 1)).toEqual(['2027-01-04']);
  });
});

describe('plan links', () => {
  it('round-trip', () => {
    const plan = { usernames: ['alice', 'bob'], weekday: 3, window };
    expect(parsePlanParams(new URLSearchParams(planPath(plan).split('?')[1]))).toEqual(plan);
  });
  it.each(['', 'with=alice&day=9&from=600&to=700', 'with=alice&day=2&from=700&to=600', 'with=alice&day=2', 'day=2&from=600&to=700'])(
    'rejects %j',
    (query) => expect(parsePlanParams(new URLSearchParams(query))).toBeNull()
  );
});

it('joins names', () => {
  expect(joinNames(['@a'])).toBe('@a');
  expect(joinNames(['@a', '@b', '@c'])).toBe('@a, @b and @c');
});

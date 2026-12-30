// @vitest-environment jsdom
// src/lib/__tests__/analytics.test.ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const insert = vi.fn();
vi.mock('../supabase', () => ({
  supabase: { from: (table: string) => ({ insert: (row: unknown) => insert(table, row) }) },
}));

const { logAppOpen, logCompareGroup, logSponsorClick, logSponsorView } = await import('../analytics');

const view = (sponsor: string, user = 'me') => ['sponsor_events', { sponsor_id: sponsor, user_id: user, event_type: 'view' }];

beforeEach(() => {
  localStorage.clear();
  insert.mockReset().mockResolvedValue({ error: null });
  vi.useFakeTimers({ now: new Date('2027-02-02T18:00:00Z') });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('sponsor views and clicks', () => {
  it('sends one view a day for each sponsor and each student', () => {
    logSponsorView('me', 'cafe');
    logSponsorView('me', 'cafe');
    logSponsorView('me', 'gym');
    logSponsorView('you', 'cafe');
    logSponsorView('me', 'cafe');
    expect(insert.mock.calls).toEqual([view('cafe'), view('gym'), view('cafe', 'you')]);
  });

  it('starts over at midnight in Montreal', () => {
    logSponsorView('me', 'cafe');
    vi.setSystemTime(new Date('2027-02-03T04:59:00Z')); // 11:59 PM
    logSponsorView('me', 'cafe');
    expect(insert).toHaveBeenCalledTimes(1);
    vi.setSystemTime(new Date('2027-02-03T05:00:00Z'));
    logSponsorView('me', 'cafe');
    expect(insert).toHaveBeenCalledTimes(2);
  });

  it('sends every click', () => {
    logSponsorClick('me', 'cafe');
    logSponsorClick('me', 'cafe');
    expect(insert.mock.calls).toEqual(Array(2).fill(['sponsor_events', { sponsor_id: 'cafe', user_id: 'me', event_type: 'click' }]));
  });

  it('never breaks the page: blocked storage, a refused row, no network', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    insert.mockResolvedValueOnce({ error: { code: '23505', message: 'duplicate' } }).mockRejectedValueOnce(new Error('offline'));
    expect(() => logSponsorView('me', 'cafe')).not.toThrow();
    expect(() => logSponsorView('me', 'cafe')).not.toThrow();
    await vi.runAllTimersAsync();
    expect(insert).toHaveBeenCalledTimes(2);
  });
});

describe('app events', () => {
  it('still go to their own table', () => {
    logAppOpen('me');
    logAppOpen('me');
    logCompareGroup('me', 3);
    expect(insert.mock.calls).toEqual([
      ['app_events', { user_id: 'me', kind: 'open', friend_count: null }],
      ['app_events', { user_id: 'me', kind: 'compare_group', friend_count: 3 }],
    ]);
  });
});

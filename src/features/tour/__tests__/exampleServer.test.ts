// src/features/tour/__tests__/exampleServer.test.ts
import { beforeAll, describe, expect, it } from 'vitest';
import { epochToZoned, isoWeekday, todayIn } from '@/domain/zonedTime';
import { exampleServer } from '../exampleServer';
import { exampleDay, exampleWeek, FRIENDS, SPACES, type ExampleWeek } from '../exampleWeek';

const zone = 'America/Toronto';
const viewer = {
  id: 'me',
  username: 'moss_b21',
  display_name: 'Moss',
  avatar_url: null,
  invite_code: 'abc',
  school: 'vanier',
  banner: null,
  shiny_username: false,
  pinned: false,
};
const REST = 'https://example.supabase.co/rest/v1';

let week: ExampleWeek;
let answer: ReturnType<typeof exampleServer>;
beforeAll(() => {
  week = exampleWeek(viewer, Date.parse('2026-12-31T19:00:00Z'), zone);
  answer = exampleServer(week);
});
const read = async (path: string, init?: RequestInit) => (await answer(`${REST}${path}`, init)!.json()) as Record<string, unknown>[];

describe('the example day', () => {
  // Every day of a week, late in the evening, when the date in UTC is already the next one.
  it.each([28, 29, 30, 31].map((d) => `2026-12-${d}T03:30:00Z`).concat('2027-01-01T03:30:00Z', '2027-01-02T03:30:00Z', '2027-01-03T03:30:00Z'))(
    'is a Tuesday still to come, seen from %s',
    (now) => {
      const day = exampleDay(Date.parse(now), zone);
      expect(isoWeekday(day.date)).toBe(2);
      expect(day.date > todayIn(zone, Date.parse(now))).toBe(true);
      expect(epochToZoned(day.now, zone)).toMatchObject({ date: day.date });
    }
  );

  it.each(['2027-02-10', '2027-05-28', '2027-07-28', '2027-08-02', '2027-12-29'])('is inside its term in %s', (date) => {
    const made = exampleWeek(viewer, Date.parse(`${date}T15:00:00Z`), zone);
    const [term] = made.terms;
    expect(term.first_day! <= made.date).toBe(true);
    expect(term.last_day! > made.date).toBe(true);
    for (const off of made.daysOff) expect(off.day !== made.date && off.day <= term.last_day!).toBe(true);
  });
});

describe('reading', () => {
  it('filters like the database does', async () => {
    const mine = await read('/classes?select=*&user_id=eq.me');
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((c) => c.user_id === 'me')).toBe(true);
    const both = await read(`/classes?select=*&user_id=in.(${FRIENDS.maya},${FRIENDS.theo})`);
    expect(new Set(both.map((c) => c.user_id))).toEqual(new Set([FRIENDS.maya, FRIENDS.theo]));
  });

  it('has one file next to the links, and an address for it that goes nowhere', async () => {
    const files = (await read('/space_resources?select=*')).filter((r) => r.file_path !== null);
    expect(files).toHaveLength(1);
    const signed = await answer('https://example.supabase.co/storage/v1/object/sign/space-files', {
      method: 'POST',
      body: JSON.stringify({ expiresIn: 3600, paths: [files[0].file_path] }),
    })!.json();
    expect(signed).toEqual([{ error: null, path: files[0].file_path, signedURL: expect.stringContaining(String(files[0].file_path)) }]);
  });

  it('sends one row, not a list, when one is asked for', async () => {
    const one = await answer(`${REST}/spaces?select=*&id=eq.${SPACES.calc}`, {
      headers: { Accept: 'application/vnd.pgrst.object+json' },
    })!.json();
    expect(one).toMatchObject({ id: SPACES.calc });
  });
});

describe('writing', () => {
  it.each(['POST', 'PATCH', 'DELETE'])('says yes to a %s and sends it nowhere', (method) => {
    const response = answer(`${REST}/friendships?id=eq.1`, { method, body: '{}' });
    expect(response).not.toBeNull();
    expect(response!.ok).toBe(true);
  });
});

it('leaves signing in to the real server', () => {
  expect(answer('https://example.supabase.co/auth/v1/token?grant_type=refresh_token', { method: 'POST' })).toBeNull();
});

describe('Omnivox', () => {
  it('is not there for a student who does not have it', async () => {
    expect(await read('/coursework_sync?select=enabled')).toEqual([]);
  });

  it('is there for one who does, before and after they log in', async () => {
    const theirs = exampleWeek(viewer, Date.parse('2026-12-31T19:00:00Z'), zone, true);
    const ask = exampleServer(theirs);
    const get = async (path: string) => (await ask(`${REST}${path}`)!.json()) as Record<string, unknown>[];
    expect(await get('/coursework_sync?select=*')).toEqual([expect.objectContaining({ enabled: true })]);
    expect((await get('/coursework?select=*&order=due_at')).length).toBeGreaterThan(5);
    theirs.loggedIn = false;
    expect(await get('/coursework_sync?select=*')).toEqual([expect.objectContaining({ enabled: false, last_ok_at: null })]);
    expect(await get('/coursework?select=*&order=due_at')).toEqual([]);
  });
});

describe('the college’s own dates', () => {
  // The last one is a Tuesday that is itself the end of its month.
  it.each(['2026-12-31', '2027-02-10', '2027-05-28', '2027-08-30'])('are still to come and in the month on screen, seen from %s', (day) => {
    const { date, collegeDates } = exampleWeek(viewer, Date.parse(`${day}T15:00:00Z`), zone);
    expect(collegeDates).toHaveLength(1);
    expect(collegeDates[0].first_day >= date).toBe(true);
    expect(collegeDates[0].first_day.slice(0, 7)).toBe(date.slice(0, 7));
  });

  it('are not promised to a student whose college has none', () => {
    const now = Date.parse('2026-12-31T19:00:00Z');
    for (const school of [null, 'default', 'john-abbott']) expect(exampleWeek({ ...viewer, school }, now, zone).collegeDates).toEqual([]);
  });
});

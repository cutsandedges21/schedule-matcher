// @vitest-environment jsdom
// src/features/compare/__tests__/PlanPage.test.tsx
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { buildCalendar, friendDays } from '@/domain/classDays';
import { LISTED, TERMS } from '@/domain/__tests__/collegeDates';

const published = { from: '2026-12-01', to: '2027-10-01', viewerSchool: 'vanier', terms: TERMS, listed: LISTED };
const mine = friendDays(buildCalendar({ ...published, mine: [] }), 'vanier').days;
const calendar = buildCalendar({ ...published, mine });

const person = (username: string, school: string) => ({ id: username, username, displayName: null, school, pinned: false });

/** Who is in which of my spaces. */
const memberships = [
  { space_id: 'crew', user_id: 'noah' },
  { space_id: 'lab', user_id: 'amelie' },
];
vi.mock('@/lib/supabase', () => ({
  supabase: { from: () => ({ select: () => ({ in: async (_column: string, ids: string[]) => ({ data: memberships.filter((m) => ids.includes(m.user_id)), error: null }) }) }) },
}));
const spaces = { createSpace: vi.fn(async () => 'fresh'), inviteByUsername: vi.fn(async () => {}) };
vi.mock('@/features/spaces/api', () => ({
  createSpace: () => spaces.createSpace(),
  inviteByUsername: () => spaces.inviteByUsername(),
  listMySpaces: async () => [
    { id: 'crew', name: 'Calc crew' },
    { id: 'lab', name: 'Lab group' },
  ],
}));
vi.mock('@/components/Toast', () => ({ useToast: () => vi.fn() }));
vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ session: { user: { id: 'me' } }, profile: { username: 'me', school: 'vanier' } }),
}));
vi.mock('@/features/friends/useFriends', () => ({
  useFriends: () => ({ friends: [person('noah', 'vanier'), person('amelie', 'dawson')], loading: false, error: null }),
}));
vi.mock('@/features/school/useClassCalendar', () => ({ useClassCalendar: () => ({ calendar, loading: false }) }));

const { default: PlanPage } = await import('../PlanPage');

let address = new URL('http://app');
function Where() {
  const { pathname, search } = useLocation();
  address = new URL(pathname + search, 'http://app');
  return null;
}
async function open(query: string) {
  render(
    <MemoryRouter initialEntries={[`/plan?${query}`]}>
      <PlanPage />
      <Where />
    </MemoryRouter>
  );
  await screen.findByRole('heading', { level: 1 });
}
const dates = () => [...screen.getByRole('group', { name: 'Which day' }).querySelectorAll('button')].map((b) => b.textContent);
const starts = () => [...screen.getByLabelText('Starts').querySelectorAll('option')].map((o) => o.textContent);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-29T10:30:00-05:00'));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('a time from the usual week', () => {
  it('is offered from the first week everyone is back', async () => {
    await open('with=noah&day=2&from=720&to=900');
    expect(dates()).toEqual(['Jan 19', 'Jan 26', 'Feb 2', 'Feb 9']);
    cleanup();
    await open('with=noah,amelie&day=2&from=720&to=900');
    expect(dates()).toEqual(['Jan 26', 'Feb 2', 'Feb 9', 'Feb 16']);
  });
});

describe('a time from this very week', () => {
  it('is for that one date, and only what is left of it', async () => {
    await open('with=noah&on=2026-12-29&from=480&to=780');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Tuesday, Dec 29');
    expect(screen.queryByRole('group', { name: 'Which day' })).toBeNull();
    expect(starts()[0]).toBe('11:00 AM');
  });

  it('says so once it is over', async () => {
    await open('with=noah&on=2026-12-28&from=480&to=780');
    expect(screen.getByText('That time has passed')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Compare' }).getAttribute('href')).toBe('/compare?with=noah');
  });
});

describe('a space for it', () => {
  const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

  it('is optional: left alone, the plan is for the people in it', async () => {
    await open('with=noah&on=2026-12-29&from=720&to=900');
    expect(screen.getByRole('button', { name: 'No space' }).getAttribute('aria-pressed')).toBe('true');
    press('Continue');
    expect(address.pathname).toBe('/plans/new');
    expect(address.searchParams.get('invite')).toBe('noah');
    expect(new Date(Number(address.searchParams.get('start'))).toISOString()).toBe('2026-12-29T17:00:00.000Z');
  });

  it('can be one everybody in the plan is already in', async () => {
    await open('with=noah&on=2026-12-29&from=720&to=900');
    fireEvent.click(await screen.findByRole('button', { name: 'Calc crew' }));
    // Noah is not in that one.
    expect(screen.queryByRole('button', { name: 'Lab group' })).toBeNull();
    press('Continue');
    expect(address.pathname).toBe('/spaces/crew/events/new');
  });

  it('can be a new one', async () => {
    await open('with=noah&on=2026-12-29&from=720&to=900');
    press('New space');
    press('Continue');
    await vi.waitFor(() => expect(address.pathname).toBe('/spaces/fresh/events/new'));
    expect(spaces.inviteByUsername).toHaveBeenCalledTimes(1);
  });
});

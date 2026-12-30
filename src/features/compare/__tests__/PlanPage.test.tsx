// @vitest-environment jsdom
// src/features/compare/__tests__/PlanPage.test.tsx
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { buildCalendar, friendDays } from '@/domain/classDays';
import { LISTED, TERMS } from '@/domain/__tests__/collegeDates';

const published = { from: '2026-12-01', to: '2027-10-01', viewerSchool: 'vanier', terms: TERMS, listed: LISTED };
const mine = friendDays(buildCalendar({ ...published, mine: [] }), 'vanier').days;
const calendar = buildCalendar({ ...published, mine });

const person = (username: string, school: string) => ({ id: username, username, displayName: null, school, pinned: false });

vi.mock('@/lib/supabase', () => {
  const answer = { data: [], error: null };
  const one = { data: { timezone: 'America/Toronto' }, error: null };
  return {
    supabase: {
      from: () => ({ select: () => ({ in: async () => answer, eq: () => ({ maybeSingle: async () => one }) }) }),
    },
  };
});
vi.mock('@/features/spaces/api', () => ({ createSpace: vi.fn(), inviteByUsername: vi.fn(), listMySpaces: async () => [] }));
vi.mock('@/components/Toast', () => ({ useToast: () => vi.fn() }));
vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ session: { user: { id: 'me' } }, profile: { username: 'me', school: 'vanier' } }),
}));
vi.mock('@/features/friends/useFriends', () => ({
  useFriends: () => ({ friends: [person('noah', 'vanier'), person('amelie', 'dawson')], loading: false, error: null }),
}));
vi.mock('@/features/school/useClassCalendar', () => ({ useClassCalendar: () => ({ calendar, loading: false }) }));

const { default: PlanPage } = await import('../PlanPage');

async function open(query: string) {
  render(
    <MemoryRouter initialEntries={[`/plan?${query}`]}>
      <PlanPage />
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

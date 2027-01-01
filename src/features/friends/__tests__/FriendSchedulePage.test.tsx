// @vitest-environment jsdom
// src/features/friends/__tests__/FriendSchedulePage.test.tsx
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { buildCalendar } from '@/domain/classDays';
import { LISTED, TERMS } from '@/domain/__tests__/collegeDates';

const calendar = buildCalendar({
  from: '2026-12-01', to: '2027-10-01', viewerSchool: 'vanier', mine: [], terms: TERMS, listed: LISTED,
});
let classRows: object[] = [];

vi.mock('@/lib/supabase', () => {
  const profile = { id: 'amelie', username: 'amelie', display_name: 'Amélie Roy', school: 'dawson' };
  return {
    supabase: {
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: profile, error: null }),
            order: async () => ({ data: classRows, error: null }),
          }),
        }),
      }),
    },
  };
});
const session = { user: { id: 'me' } };
vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ session }) }));
vi.mock('@/components/Toast', () => ({ useToast: () => vi.fn() }));
vi.mock('@/components/ConfirmDialog', () => ({ useConfirm: () => vi.fn() }));
vi.mock('../useFriends', () => ({ areFriends: async () => true, removeFriend: vi.fn() }));
vi.mock('@/features/school/useClassCalendar', () => ({ useClassCalendar: () => ({ calendar, loading: false }) }));
// What it is given is this page's business; what it draws is not.
vi.mock('@/features/schedule/ScheduleGrid', () => ({
  default: ({ week }: { week?: { date: string }[] }) => <p>{week ? `Week of ${week[0].date}` : 'No dates'}</p>,
}));

const { default: FriendSchedulePage } = await import('../FriendSchedulePage');

function open(at: string) {
  vi.setSystemTime(new Date(`${at}T10:30:00-05:00`));
  render(
    <MemoryRouter initialEntries={['/u/amelie']}>
      <Routes>
        <Route path="/u/:username" element={<FriendSchedulePage />} />
      </Routes>
    </MemoryRouter>
  );
  return screen.findByRole('heading', { level: 1 });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  classRows = [
    { id: 'c', user_id: 'amelie', name: 'Chem', instructor: null, room: null, course_code: null, section: null, days: [2], start_minute: 600, end_minute: 720, color: 'indigo', sort_order: 0 },
  ];
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('a friend’s timetable', () => {
  it('is their real week in term', async () => {
    await open('2027-02-02');
    expect(screen.getByText('Week of 2027-02-01')).toBeTruthy();
  });

  it('is their break during one, with their classes there and back', async () => {
    await open('2026-12-29');
    expect(screen.getByRole('heading', { name: 'Winter break' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'See their classes' }));
    expect(screen.getByText('No dates')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back to break' }));
    expect(screen.getByRole('heading', { name: 'Winter break' })).toBeTruthy();
  });

  it('is missing only for somebody without classes', async () => {
    classRows = [];
    await open('2026-12-29');
    expect(screen.getByText('No schedule yet.')).toBeTruthy();
    expect(screen.queryByText('Winter break')).toBeNull();
  });
});

describe('a friend’s timetable between two semesters', () => {
  const saved = (at: string) => {
    classRows = classRows.map((row) => ({ ...row, created_at: at }));
  };

  it('keeps last semester’s classes away for good', async () => {
    saved('2026-09-01T15:00:00Z');
    await open('2026-12-29');
    expect(screen.getByRole('heading', { name: 'Winter break' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'See their classes' })).toBeNull();
    cleanup();
    await open('2027-02-02');
    expect(screen.getByText('No new schedule yet.')).toBeTruthy();
  });

  it('shows the new ones from the day registration ends', async () => {
    saved('2027-01-12T15:00:00Z');
    await open('2027-01-15'); // Dawson: January 18
    expect(screen.getByRole('heading', { name: 'Winter break' })).toBeTruthy();
    cleanup();
    await open('2027-02-02');
    expect(screen.getByText('Week of 2027-02-01')).toBeTruthy();
  });
});

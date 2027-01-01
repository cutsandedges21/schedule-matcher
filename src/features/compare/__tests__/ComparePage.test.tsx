// @vitest-environment jsdom
// src/features/compare/__tests__/ComparePage.test.tsx
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useLayoutEffect, type ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { buildCalendar, friendDays } from '@/domain/classDays';
import { LISTED, TERMS } from '@/domain/__tests__/collegeDates';
import type { ClassMeeting } from '@/domain/types';

const range = { from: '2026-12-01', to: '2027-10-01' };
const published = { ...range, viewerSchool: 'vanier', terms: TERMS, listed: LISTED };
const mine = friendDays(buildCalendar({ ...published, mine: [] }), 'vanier').days;
const calendar = buildCalendar({ ...published, mine });

/** Left out, the classes count as this term's. */
let savedOn: string | null = null;
const person = (username: string, school: string | null) => ({ id: username, username, displayName: null, school, pinned: false });
/** Tuesdays, 10 to 12. */
const chem: ClassMeeting = {
  id: 'chem', name: 'Chem', instructor: null, room: null, courseCode: null, section: null,
  days: [2], startMinute: 600, endMinute: 720, color: 'indigo',
};

vi.mock('@/lib/analytics', () => ({ logCompareGroup: vi.fn(), logComparePair: vi.fn() }));
vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ session: { user: { id: 'me' } }, profile: { username: 'me', school: 'vanier' } }),
}));
vi.mock('@/features/friends/useFriends', () => ({
  useFriends: () => ({ friends: [person('noah', 'vanier'), person('jordan', null), person('zoe', 'vanier')], loading: false, error: null }),
}));
vi.mock('@/features/school/useClassCalendar', () => ({ useClassCalendar: () => ({ calendar, loading: false }) }));
vi.mock('@/features/sponsors/WhereToMeet', () => ({ default: () => null }));
vi.mock('../useGroupSchedules', () => ({
  useGroupSchedules: () => {
    const classes = [{ ...chem, ...(savedOn ? { savedOn } : {}) }];
    return { byUser: { me: classes, noah: classes, jordan: classes }, loading: false, error: null };
  },
}));

const { default: ComparePage } = await import('../ComparePage');

function open(path: string, at: string) {
  vi.setSystemTime(new Date(`${at}T10:30:00-05:00`));
  render(
    <MemoryRouter initialEntries={[path]}>
      <ComparePage />
    </MemoryRouter>
  );
}
const planLinks = () => screen.getAllByRole('link', { name: /^Plan something/ }).map((a) => a.getAttribute('href'));

beforeEach(() => {
  savedOn = null;
  localStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('who is free now', () => {
  it('has nobody in class during the break, and says it is one', () => {
    open('/compare?with=', '2026-12-29');
    expect(screen.getByText('2 of 3 friends are free right now.')).toBeTruthy();
    expect(screen.getAllByText('Winter break')).toHaveLength(2);
    // Decided on the classes she has, not on the ones that run this week.
    expect(screen.getByText('No schedule yet')).toBeTruthy();
  });

  it('is as it was on an ordinary day', () => {
    open('/compare?with=', '2027-02-02');
    expect(screen.getAllByText('In class till 12:00')).toHaveLength(2);
  });
});

describe('the week of a group', () => {
  it('is this week during a break, with the usual one a tap away', () => {
    open('/compare?with=noah', '2026-12-29');
    expect(screen.getByText('Winter break for both of you.')).toBeTruthy();
    expect(planLinks()).toHaveLength(1);
    expect(planLinks()[0]).toContain('on=2026-12-29');
    expect(screen.queryByText(/No schedule yet for/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Usual week' }));
    expect(planLinks()).toHaveLength(2);
    expect(planLinks()[0]).toContain('day=2');
    expect(planLinks()[0]).not.toContain('on=');
  });

  it('has no switch in an ordinary week', () => {
    open('/compare?with=noah', '2027-02-02');
    expect(screen.queryByRole('group', { name: 'Which week' })).toBeNull();
    expect(planLinks()).toHaveLength(2);
    expect(planLinks()[0]).toContain('day=2');
  });

  it('offers no plan for a day that is over', () => {
    open('/compare?with=noah', '2026-12-29');
    fireEvent.click(within(screen.getByRole('group', { name: 'Day' })).getAllByRole('button')[0]);
    expect(screen.getByText('Passed')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /^Plan something/ })).toBeNull();
  });
});

describe('coming back to the group you left', () => {
  const FACE = { name: /noah/i };

  it('opens on it, without showing the list of friends first', () => {
    localStorage.setItem('sm:compare-with', 'noah');
    vi.setSystemTime(new Date('2027-02-02T10:30:00-05:00'));
    let first = '';
    function FirstDrawing({ children }: { children: ReactNode }) {
      useLayoutEffect(() => { first = document.body.textContent ?? ''; }, []);
      return children;
    }
    render(
      <MemoryRouter initialEntries={['/compare']}>
        <FirstDrawing><ComparePage /></FirstDrawing>
      </MemoryRouter>
    );
    expect(first).toContain('Both free Tuesday');
    expect(first).not.toContain('Tap a friend to see');
  });

  it('lets go of it when the last face is cleared', () => {
    localStorage.setItem('sm:compare-with', 'noah');
    open('/compare', '2027-02-02');
    fireEvent.click(screen.getAllByRole('button', FACE)[0]);
    expect(screen.getByText(/^Tap a friend to see/)).toBeTruthy();
    expect(localStorage.getItem('sm:compare-with')).toBeNull();
  });
});

describe('between two semesters', () => {
  beforeEach(() => {
    savedOn = '2026-09-01';
  });

  it('offers no usual week, and calls nobody’s schedule missing', () => {
    open('/compare?with=noah', '2026-12-29');
    expect(screen.getByText('Winter break for both of you.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Usual week' })).toBeNull();
    expect(screen.queryByText('Chem')).toBeNull();
    expect(screen.queryByText(/counts? as free/)).toBeNull();
  });

  it('still says who is on a break right now', () => {
    open('/compare?with=', '2026-12-29');
    expect(screen.getAllByText('Winter break')).toHaveLength(2);
  });

  it('calls last semester’s schedules missing once the new one is on', () => {
    open('/compare?with=', '2027-02-02');
    expect(screen.queryByText(/In class/)).toBeNull();
    expect(screen.getAllByText('No schedule yet')).toHaveLength(3);
    cleanup();
    open('/compare?with=noah', '2027-02-02');
    expect(screen.getByText(/No schedule yet for you and noah/i)).toBeTruthy();
  });

  it('is an ordinary week again with new classes', () => {
    savedOn = '2027-01-12';
    open('/compare?with=', '2027-02-02');
    expect(screen.getAllByText('In class till 12:00')).toHaveLength(2);
  });
});

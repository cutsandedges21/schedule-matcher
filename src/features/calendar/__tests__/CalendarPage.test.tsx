// src/features/calendar/__tests__/CalendarPage.test.tsx
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { CollegeDate } from '@/domain/schoolCalendar';

const listCollegeDates = vi.hoisted(() => vi.fn());
const coursework = vi.hoisted(() => ({ data: undefined as unknown }));
vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ session: { user: { id: 'me' } }, profile: { id: 'me', school: 'dawson' } }),
}));
vi.mock('@/features/school/api', () => ({ listCollegeDates, listMyClassDays: async () => [] }));
vi.mock('@/features/events/api', () => ({ listMyEvents: async () => [] }));
vi.mock('@/features/coursework/api', () => ({ useCoursework: () => coursework }));
vi.mock('@/features/schedule/useSchedule', () => ({ useSchedule: () => ({ classes: [] }) }));
vi.mock('@/lib/useNow', () => ({ useNow: () => Date.parse('2027-05-20T15:00:00Z') }));

import CalendarPage from '../CalendarPage';

const EXAMS: CollegeDate = { title: 'Final exams', note: null, firstDay: '2027-05-19', lastDay: '2027-05-21', exams: true };
const RESERVE: CollegeDate = { title: 'Reserve exam day', note: null, firstDay: '2027-05-31', lastDay: '2027-05-31', exams: true };
const STUDY: CollegeDate = { title: 'Study day', note: null, firstDay: '2027-05-18', lastDay: '2027-05-18', exams: false };

beforeEach(() => {
  coursework.data = undefined;
  listCollegeDates.mockReset().mockResolvedValue([STUDY, EXAMS, RESERVE]);
});
afterEach(cleanup);
const open = () => render(<CalendarPage />, { wrapper: MemoryRouter });

it('asks for the month on screen and lists what is not over yet', async () => {
  open();
  expect(await screen.findByText('Final exams')).toBeTruthy();
  expect(listCollegeDates).toHaveBeenCalledWith('dawson', '2027-05-01', '2027-05-31');
  expect(screen.getByText('Until Fri, May 21, Dawson College')).toBeTruthy();
  expect(screen.getByText('Reserve exam day')).toBeTruthy();
  expect(screen.queryByText('Study day')).toBeNull();
});

it('shows an exam period on a day in the middle of it', async () => {
  open();
  fireEvent.click(await screen.findByRole('button', { name: 'Friday, May 21, Final exams' }));
  expect(screen.getByText('Final exams')).toBeTruthy();
  expect(screen.queryByText('Reserve exam day')).toBeNull();
});

it('says so when they cannot be loaded, instead of showing a month without deadlines', async () => {
  listCollegeDates.mockRejectedValue(new Error('offline'));
  open();
  expect(await screen.findByText(/offline|Could not load your college’s dates/)).toBeTruthy();
});

it('leaves them out for a student who switched their college’s calendar off', async () => {
  coursework.data = { items: [], sync: { hidden: ['calendar'], status: 'ok', lastOkAt: null } };
  open();
  expect(await screen.findByText(/No plans this month/)).toBeTruthy();
  expect(screen.queryByText('Final exams')).toBeNull();
});

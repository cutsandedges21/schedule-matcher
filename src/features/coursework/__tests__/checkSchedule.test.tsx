// @vitest-environment jsdom
// src/features/coursework/__tests__/checkSchedule.test.tsx
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ClassMeeting } from '@/domain/types';
import type { Coursework } from '../api';

let data: Coursework | null;
let mine: { classes: ClassMeeting[]; loading: boolean; error: string | null };
const checked = vi.fn();
const save = vi.fn();
vi.mock('../api', () => ({ useCoursework: () => ({ data, loading: false, error: null }), scheduleChecked: () => checked() }));
vi.mock('@/features/schedule/useSchedule', () => ({ useSchedule: () => mine, saveSchedule: (...args: unknown[]) => save(...args) }));
vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ session: { user: { id: 'u1' } } }) }));
const { default: CheckSchedulePage } = await import('../CheckSchedulePage');

const calculus = { name: 'Calculus I', instructor: null, room: 'D-210', courseCode: '201-SN2-RE', section: '00003', days: [1], startMinute: 480, endMinute: 600 };
const open = () =>
  render(
    <MemoryRouter initialEntries={['/schedule/omnivox']}>
      <Routes>
        <Route path="/schedule/omnivox" element={<CheckSchedulePage />} />
        <Route path="/schedule" element={<p>The schedule</p>} />
      </Routes>
    </MemoryRouter>,
  );
const press = (name: string) => act(async () => void fireEvent.click(screen.getByRole('button', { name })));

beforeEach(() => {
  data = { sync: { status: 'ok', lastOkAt: 1, hidden: [] }, items: [], schedule: { term: '20271', missed: 0, classes: [calculus] } };
  mine = { classes: [], loading: false, error: null };
  checked.mockResolvedValue(undefined);
  save.mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it('saves nothing until the student does, then does not ask again', async () => {
  open();
  expect(screen.getByText(/Winter 2027, from Omnivox/)).toBeDefined();
  expect(screen.queryByRole('button', { name: 'Keep the one I have' })).toBeNull();
  expect(save).not.toHaveBeenCalled();
  await press('Save schedule');
  expect(save).toHaveBeenCalledWith([calculus]);
  expect(checked).toHaveBeenCalledOnce();
  expect(screen.getByText('The schedule')).toBeDefined();
});

it('can be turned down, and that changes nothing', async () => {
  mine.classes = [{ ...calculus, id: 'c', color: 'rose', room: 'A-1' }];
  open();
  expect(screen.getByText(/Saving replaces the schedule you have now/)).toBeDefined();
  await press('Keep the one I have');
  expect(save).not.toHaveBeenCalled();
  expect(checked).toHaveBeenCalledOnce();
  expect(screen.getByText('The schedule')).toBeDefined();
});

it('stays open when saving failed', async () => {
  save.mockRejectedValue(new Error('Could not save your schedule. Nothing was changed.'));
  open();
  await press('Save schedule');
  expect(screen.getByRole('alert').textContent).toMatch(/Nothing was changed/);
  expect(checked).not.toHaveBeenCalled();
});

it('says when a time could not be read, and will not guess without the student’s own classes', () => {
  data!.schedule!.missed = 1;
  open();
  expect(screen.getByText(/One class time in Omnivox could not be read/)).toBeDefined();
  cleanup();
  mine.error = 'Could not load this schedule.';
  open();
  expect(screen.queryByRole('button', { name: 'Save schedule' })).toBeNull();
});

it('is no page for others, and leads on when there is nothing to check', () => {
  data!.schedule = null;
  open();
  expect(screen.getByText('The schedule')).toBeDefined();
  cleanup();
  data = null;
  open();
  expect(screen.queryByText('Check your classes')).toBeNull();
});

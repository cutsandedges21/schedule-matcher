// @vitest-environment jsdom
// src/features/events/__tests__/plans.test.tsx
//
// A plan in no space: the form, and the page of one.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ConfirmProvider } from '@/components/ConfirmDialog';
import type { SpaceEvent } from '@/domain/events';

const api = { createPlan: vi.fn(), updateEvent: vi.fn(), getEvent: vi.fn(), respondToEvent: vi.fn(), deleteEvent: vi.fn() };
vi.mock('../api', () => ({
  createPlan: (...args: unknown[]) => api.createPlan(...args),
  createEvent: vi.fn(),
  updateEvent: (...args: unknown[]) => api.updateEvent(...args),
  getEvent: (id: string) => api.getEvent(id),
  respondToEvent: (...args: unknown[]) => api.respondToEvent(...args),
  deleteEvent: (id: string) => api.deleteEvent(id),
  listPeople: async (ids: string[]) => ids.map((id) => ({ userId: id, profile: { username: id, school: 'vanier' } })),
}));
vi.mock('@/features/tasks/api', () => ({ listSpaceTasks: vi.fn() }));
vi.mock('@/features/sponsors/WhereToMeet', () => ({ default: () => null }));
vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ session: { user: { id: 'me' } }, profile: { username: 'riley', school: 'vanier' } }),
}));
let friends: { id: string; username: string; school: null; pinned: boolean }[];
vi.mock('@/features/friends/useFriends', () => ({ useFriends: () => ({ friends, loading: false, error: null }) }));

const { default: PlanFormPage } = await import('../PlanFormPage');
const { default: PlanDetailPage } = await import('../PlanDetailPage');

const START = Date.parse('2027-02-02T20:00:00Z');
const plan: SpaceEvent = {
  id: 'p1',
  spaceId: null,
  title: 'Study session',
  description: null,
  location: 'Library',
  meetingUrl: null,
  startsAt: START,
  endsAt: START + 3_600_000,
  timezone: 'America/Toronto',
  repeatWeeklyUntil: null,
  status: 'confirmed',
  organizerId: 'me',
  pollId: null,
  createdAt: '2027-02-01T00:00:00Z',
  updatedAt: '2027-02-01T00:00:00Z',
  attendees: [
    { userId: 'me', response: 'going' },
    { userId: 'maya', response: 'pending' },
  ],
} as SpaceEvent;

let at = '';
function Where() {
  at = useLocation().pathname;
  return null;
}
async function open(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <ConfirmProvider>
        <Routes>
          <Route path="/plans/new" element={<PlanFormPage />} />
          <Route path="/plans/:eventId/edit" element={<PlanFormPage />} />
          <Route path="/plans/:eventId" element={<PlanDetailPage />} />
          <Route path="*" element={<p>Elsewhere</p>} />
        </Routes>
        <Where />
      </ConfirmProvider>
    </MemoryRouter>
  );
  await act(async () => {});
}
const press = (name: string | RegExp) => act(async () => void fireEvent.click(screen.getByRole('button', { name })));
const faces = () => [...screen.getByRole('list', { name: 'Who is invited' }).querySelectorAll('button')].map((b) => b.textContent);
const newPlan = `/plans/new?start=${START}&end=${START + 3_600_000}&title=Study+session&invite=maya`;

beforeEach(() => {
  vi.setSystemTime(Date.parse('2027-02-01T15:00:00Z'));
  friends = ['maya', 'theo'].map((id) => ({ id, username: id, school: null, pinned: false }));
  friends.push({ id: 'official', username: 'schedulematcher', school: null, pinned: true });
  api.createPlan.mockResolvedValue('p1');
  api.updateEvent.mockResolvedValue(undefined);
  api.deleteEvent.mockResolvedValue(undefined);
  api.getEvent.mockResolvedValue(plan);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

it('makes one with the friends it came with', async () => {
  await open(newPlan);
  expect(faces()).toEqual([expect.stringContaining('You'), expect.stringContaining('maya')]);
  await press('Create plan');
  expect(api.createPlan).toHaveBeenCalledWith(expect.objectContaining({ title: 'Study session', startsAt: START }), ['maya']);
  expect(at).toBe('/plans/p1');
});

it('can take more friends along, but not the official account', async () => {
  await open(newPlan);
  await press('Invite more friends');
  expect(faces()).toHaveLength(3);
  await press(/theo/);
  await press('Create plan');
  expect(api.createPlan).toHaveBeenCalledWith(expect.anything(), ['maya', 'theo']);
});

it('needs somebody to plan with', async () => {
  await open(newPlan);
  await press(/maya/);
  await press('Create plan');
  expect(screen.getByText('Pick at least one friend for this plan.')).toBeTruthy();
  expect(api.createPlan).not.toHaveBeenCalled();
  cleanup();
  friends = friends.filter((f) => f.pinned);
  await open('/plans/new');
  expect(screen.getByRole('link', { name: 'Friends' })).toBeTruthy();
});

it('shows one, with nothing that needs a space', async () => {
  await open('/plans/p1');
  expect(screen.getByRole('heading', { name: 'Study session' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Edit' }).getAttribute('href')).toBe('/plans/p1/edit');
  expect(screen.queryByRole('link', { name: 'Add a task' })).toBeNull();
  expect(document.body.textContent).not.toMatch(/\bevent\b/i);
  expect(document.querySelector('a[href*="/spaces/"]')).toBeNull();
});

it('goes back to the calendar once deleted', async () => {
  await open('/plans/p1');
  await press('Delete');
  const sure = screen.getAllByRole('button', { name: 'Delete' }).at(-1)!;
  await act(async () => void fireEvent.click(sure));
  expect(api.deleteEvent).toHaveBeenCalledWith('p1');
  expect(at).toBe('/calendar');
});

it('is only for whoever made it to change', async () => {
  api.getEvent.mockResolvedValue({ ...plan, organizerId: 'maya' });
  await open('/plans/p1');
  expect(screen.queryByRole('link', { name: 'Edit' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
});

it('says so when it is gone, and passes one that is in a space on to it', async () => {
  api.getEvent.mockResolvedValue(null);
  await open('/plans/p1');
  expect(screen.getByText('Plan not found')).toBeTruthy();
  cleanup();
  api.getEvent.mockResolvedValue({ ...plan, spaceId: 's1' });
  await open('/plans/p1');
  expect(at).toBe('/spaces/s1/events/p1');
});

it('saves a change and stays on the plan', async () => {
  await open('/plans/p1/edit');
  fireEvent.change(screen.getByLabelText('Where'), { target: { value: 'Cafe' } });
  await press('Save changes');
  expect(api.updateEvent).toHaveBeenCalledWith('p1', expect.objectContaining({ location: 'Cafe' }));
  expect(at).toBe('/plans/p1');
});

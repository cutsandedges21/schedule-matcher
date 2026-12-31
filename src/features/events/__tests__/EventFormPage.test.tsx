// @vitest-environment jsdom
// src/features/events/__tests__/EventFormPage.test.tsx
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SpaceEvent } from '@/domain/events';

const api = { createEvent: vi.fn(), updateEvent: vi.fn(), getEvent: vi.fn() };
vi.mock('../api', () => ({
  createEvent: (...args: unknown[]) => api.createEvent(...args),
  updateEvent: (...args: unknown[]) => api.updateEvent(...args),
  getEvent: (id: string) => api.getEvent(id),
}));
vi.mock('../useConflicts', () => ({ useConflicts: () => null }));

const me = { userId: 'me', role: 'owner', profile: { username: 'riley' } };
vi.mock('@/features/spaces/SpaceLayout', () => ({
  useSpace: () => ({ space: { id: 's1', name: 'Calc 2 crew' }, members: [me], me }),
}));

const { default: EventFormPage } = await import('../EventFormPage');

/** Nine in the morning in Montreal. */
const START = Date.parse('2027-02-02T14:00:00Z');
const END = Date.parse('2027-02-02T15:00:00Z');

async function open(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/spaces/:id/events/new" element={<EventFormPage />} />
        <Route path="/spaces/:id/events/:eventId/edit" element={<EventFormPage />} />
        <Route path="*" element={<p>Saved</p>} />
      </Routes>
    </MemoryRouter>,
  );
  await act(async () => {});
}
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const valueOf = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;
const press = (name: string) => act(async () => void fireEvent.click(screen.getByRole('button', { name })));

beforeEach(() => {
  vi.setSystemTime(Date.parse('2027-02-01T15:00:00Z'));
  api.createEvent.mockResolvedValue('e1');
  api.updateEvent.mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('EventFormPage', () => {
  it('plans on Montreal’s clock, and never mentions a time zone', async () => {
    await open('/spaces/s1/events/new');
    expect(screen.queryByText(/Times are in|time zone/i)).toBeNull();
    expect(screen.queryByRole('combobox')).toBeNull();

    type('What is it?', 'Study session');
    type('Date', '2027-02-02');
    type('Starts', '09:00');
    type('Ends', '10:00');
    await press('Create event');
    expect(api.createEvent).toHaveBeenCalledWith(
      's1',
      expect.objectContaining({ startsAt: START, endsAt: END, timezone: 'America/Toronto' }),
      null,
    );
  });

  it('shows an event from when spaces had a clock of their own on Montreal’s, at the same moment', async () => {
    api.getEvent.mockResolvedValue({
      id: 'e1',
      spaceId: 's1',
      title: 'Study session',
      description: null,
      location: null,
      meetingUrl: null,
      startsAt: START,
      endsAt: END,
      timezone: 'Europe/Paris',
      repeatWeeklyUntil: null,
      status: 'confirmed',
      organizerId: 'me',
      createdAt: '2027-02-01T00:00:00Z',
      updatedAt: '2027-02-01T00:00:00Z',
      attendees: [],
    } satisfies SpaceEvent);
    await open('/spaces/s1/events/e1/edit');
    expect([valueOf('Starts'), valueOf('Ends')]).toEqual(['09:00', '10:00']);

    type('What is it?', 'Study session, moved upstairs');
    await press('Save changes');
    expect(api.updateEvent).toHaveBeenCalledWith(
      'e1',
      expect.objectContaining({ startsAt: START, endsAt: END, timezone: 'America/Toronto' }),
    );
  });
});

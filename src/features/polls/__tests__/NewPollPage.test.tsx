// @vitest-environment jsdom
// src/features/polls/__tests__/NewPollPage.test.tsx
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const createPoll = vi.fn();
vi.mock('../api', () => ({ createPoll: (...args: unknown[]) => createPoll(...args), getPoll: vi.fn() }));
let zone: string;
vi.mock('@/features/spaces/SpaceLayout', () => ({ useSpace: () => ({ space: { id: 's1', timezone: zone } }) }));
vi.mock('@/domain/zonedTime', async (original) => ({
  ...(await original<typeof import('@/domain/zonedTime')>()),
  browserTimeZone: () => 'America/Toronto',
}));

const { default: NewPollPage } = await import('../NewPollPage');

const open = (query = '') =>
  render(
    <MemoryRouter initialEntries={[`/spaces/s1/polls/new${query}`]}>
      <NewPollPage />
    </MemoryRouter>,
  );
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string) => act(async () => void fireEvent.click(screen.getByRole('button', { name })));

beforeEach(() => {
  vi.setSystemTime(Date.parse('2027-02-01T15:00:00Z'));
  createPoll.mockResolvedValue('p1');
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('NewPollPage', () => {
  it('offers times on the space’s clock, and says so when it is not yours', async () => {
    zone = 'Europe/Paris';
    open('?kind=schedule');
    expect(screen.getByText('Times are in Paris time.').closest('details')).toBeNull();

    type('Question', 'When should we meet?');
    type('Day', '2027-02-02');
    for (const start of ['15:00', '18:00']) {
      type('Starts', start);
      await press('Add this time');
    }
    await press('Post poll');
    const [, poll] = createPoll.mock.calls[0];
    expect(poll.timezone).toBe('Europe/Paris');
    expect(poll.options.map((o: { startsAt: number }) => new Date(o.startsAt).toISOString())).toEqual([
      '2027-02-02T14:00:00.000Z',
      '2027-02-02T17:00:00.000Z',
    ]);
  });

  it('says it for a closing time too', () => {
    zone = 'Europe/Paris';
    open();
    expect(screen.queryByText(/Times are in/)).toBeNull();
    fireEvent.click(screen.getByLabelText('Close it automatically'));
    expect(screen.getByText('Times are in Paris time.')).toBeDefined();
  });

  it('says nothing when it is the clock on your wall', () => {
    zone = 'America/Toronto';
    open('?kind=schedule');
    expect(screen.queryByText(/Times are in/)).toBeNull();
  });
});

// @vitest-environment jsdom
// src/features/polls/__tests__/NewPollPage.test.tsx
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const createPoll = vi.fn();
vi.mock('../api', () => ({ createPoll: (...args: unknown[]) => createPoll(...args), getPoll: vi.fn() }));
vi.mock('@/features/spaces/SpaceLayout', () => ({ useSpace: () => ({ space: { id: 's1' } }) }));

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
  it('offers times on Montreal’s clock, without saying so', async () => {
    open('?kind=schedule');
    type('Question', 'When should we meet?');
    type('Day', '2027-02-02');
    for (const start of ['15:00', '18:00']) {
      type('Starts', start);
      await press('Add this time');
    }
    expect(screen.queryByText(/Times are in|time zone/i)).toBeNull();
    await press('Post poll');
    const [, poll] = createPoll.mock.calls[0];
    expect(poll.timezone).toBe('America/Toronto');
    expect(poll.options.map((o: { startsAt: number }) => new Date(o.startsAt).toISOString())).toEqual([
      '2027-02-02T20:00:00.000Z',
      '2027-02-02T23:00:00.000Z',
    ]);
  });
});

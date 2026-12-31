// @vitest-environment jsdom
// src/features/availability/__tests__/FindTimePage.test.tsx
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PREFERENCES, type MemberAvailability } from '@/domain/availability';

const riley: MemberAvailability = {
  id: 'me',
  label: 'You',
  timezone: 'America/Toronto',
  status: 'shared',
  weekly: [],
  blocks: [],
  events: [],
  preferences: { ...DEFAULT_PREFERENCES },
};
vi.mock('../api', () => ({ fetchSpaceAvailability: async () => [riley] }));
vi.mock('@/features/sponsors/WhereToMeet', () => ({ default: () => null }));

const me = { userId: 'me', role: 'owner', profile: { username: 'riley', school: null } };
vi.mock('@/features/spaces/SpaceLayout', () => ({
  useSpace: () => ({ space: { id: 's1' }, members: [me], me }),
}));

const { default: FindTimePage } = await import('../FindTimePage');

/** The list of times, once it has been asked for. */
async function find() {
  render(
    <MemoryRouter>
      <FindTimePage />
    </MemoryRouter>,
  );
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Find times' })));
  return within(screen.getByRole('heading', { name: 'These work' }).closest('section') as HTMLElement);
}

beforeEach(() => {
  vi.setSystemTime(Date.parse('2027-02-01T15:00:00Z'));
  // jsdom has no layout to scroll.
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('FindTimePage', () => {
  it('lists the times that work, and says nothing about a time zone', async () => {
    const times = await find();
    expect(times.getAllByRole('listitem').length).toBeGreaterThan(0);
    expect(screen.queryByText(/Times are in|time zone/i)).toBeNull();
  });
});

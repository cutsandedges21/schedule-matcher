// @vitest-environment jsdom
// src/features/spaces/__tests__/PublicSpaces.test.tsx
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfirmProvider } from '@/components/ConfirmDialog';
import { ToastProvider } from '@/components/Toast';
import { MAX_SPACE_MEMBERS } from '@/domain/spaces';
import type { PublicSpace } from '@/domain/spaceMappers';

const api = { listPublicSpaces: vi.fn(), joinPublicSpace: vi.fn(), reportSpace: vi.fn() };
vi.mock('../api', () => ({
  listPublicSpaces: () => api.listPublicSpaces(),
  joinPublicSpace: (id: string) => api.joinPublicSpace(id),
  reportSpace: (id: string, reason: string) => api.reportSpace(id, reason),
}));

const { default: PublicSpaces } = await import('../PublicSpaces');

const space = (id: string, over: Partial<PublicSpace> = {}): PublicSpace => ({
  id,
  name: `Space ${id}`,
  description: null,
  kind: 'club',
  school: 'vanier',
  memberCount: 4,
  nextStart: null,
  free: null,
  joined: false,
  ...over,
});

async function show(list: PublicSpace[]) {
  api.listPublicSpaces.mockResolvedValue(list);
  render(
    <MemoryRouter initialEntries={['/spaces?show=public']}>
      <ToastProvider>
        <ConfirmProvider>
          <Routes>
            <Route path="/spaces" element={<PublicSpaces />} />
            <Route path="/spaces/:id" element={<p>Inside</p>} />
          </Routes>
        </ConfirmProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
  await act(async () => {});
}
const names = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('PublicSpaces', () => {
  it('joins with one tap and opens the space', async () => {
    api.joinPublicSpace.mockResolvedValue(undefined);
    await show([space('a')]);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Join Space a' })));
    expect(api.joinPublicSpace).toHaveBeenCalledWith('a');
    expect(screen.getByText('Inside')).toBeDefined();
  });

  it('stays put and loads the list again when somebody closed it first', async () => {
    api.joinPublicSpace.mockRejectedValue(new Error('That space is not open to join any more.'));
    await show([space('a')]);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Join Space a' })));
    expect(screen.getByText('That space is not open to join any more.')).toBeDefined();
    expect(api.listPublicSpaces).toHaveBeenCalledTimes(2);
  });

  it('filters by college, with the ones for both under either', async () => {
    await show([space('v'), space('d', { school: 'dawson' }), space('both', { school: null })]);
    expect(names()).toEqual(['Space v', 'Space d', 'Space both']);
    fireEvent.click(screen.getByRole('button', { name: 'Dawson' }));
    expect(names()).toEqual(['Space d', 'Space both']);
    fireEvent.click(screen.getByRole('button', { name: 'Vanier' }));
    expect(names()).toEqual(['Space v', 'Space both']);
  });

  it('says you are free only when you are', async () => {
    const nextStart = Date.parse('2027-02-04T22:00:00Z');
    await show([space('yes', { nextStart, free: true }), space('no', { nextStart, free: false }), space('unknown', { nextStart })]);
    const [yes, no, unknown] = screen.getAllByRole('listitem');
    expect(within(yes).getByText('You’re free')).toBeDefined();
    for (const card of [no, unknown]) {
      expect(within(card).queryByText('You’re free')).toBeNull();
      expect(within(card).getByText(/Meets/)).toBeDefined();
    }
  });

  it('offers to open one you are in, and nothing when it is full', async () => {
    await show([space('mine', { joined: true }), space('full', { memberCount: MAX_SPACE_MEMBERS })]);
    expect(screen.getByRole('link', { name: 'Open' }).getAttribute('href')).toBe('/spaces/mine');
    expect(screen.getByText('Full')).toBeDefined();
    expect(screen.queryByRole('button', { name: /^Join/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Report Space mine' })).toBeNull();
  });

  it('sends a report with the reason, and nothing when you back out', async () => {
    api.reportSpace.mockResolvedValue(undefined);
    await show([space('a')]);
    const flag = screen.getByRole('button', { name: 'Report Space a' });

    fireEvent.click(flag);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Cancel' })));
    expect(api.reportSpace).not.toHaveBeenCalled();

    fireEvent.click(flag);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Rude name' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Report' })));
    expect(api.reportSpace).toHaveBeenCalledWith('a', 'Rude name');
  });

  it('invites you to start the first one', async () => {
    await show([]);
    expect(screen.getByRole('link', { name: 'Start a public space' }).getAttribute('href')).toBe('/spaces/new?public=1');
  });
});

// @vitest-environment jsdom
// src/features/spaces/__tests__/CreateSpacePage.test.tsx
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

const createSpace = vi.fn().mockResolvedValue('new-space');
const setSpaceVisibility = vi.fn().mockResolvedValue(undefined);
vi.mock('../api', () => ({
  createSpace: (draft: unknown) => createSpace(draft),
  setSpaceVisibility: (...args: unknown[]) => setSpaceVisibility(...args),
}));
vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ profile: { school: 'vanier' } }) }));
vi.mock('@/domain/zonedTime', async (original) => ({
  ...(await original<typeof import('@/domain/zonedTime')>()),
  browserTimeZone: () => 'Europe/Paris',
}));

const { default: CreateSpacePage } = await import('../CreateSpacePage');

const show = () =>
  render(
    <MemoryRouter initialEntries={['/spaces/new']}>
      <Routes>
        <Route path="/spaces/new" element={<CreateSpacePage />} />
        <Route path="*" element={<p>Made</p>} />
      </Routes>
    </MemoryRouter>,
  );
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const create = () => act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Create space' })));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('CreateSpacePage', () => {
  it('has the description on the page, with no drawer and no time zone', () => {
    show();
    expect(screen.getByLabelText('Description').closest('details')).toBeNull();
    expect(screen.queryByText('More options')).toBeNull();
    expect(screen.queryByText(/time zone/i)).toBeNull();
  });

  it('makes the space on this device’s clock without asking', async () => {
    show();
    type('Name', 'Calc 2 crew');
    type('Description', 'Before the final');
    await create();
    expect(createSpace).toHaveBeenCalledWith({
      name: 'Calc 2 crew',
      kind: 'friends',
      description: 'Before the final',
      timezone: 'Europe/Paris',
    });
    expect(screen.getByText('Made')).toBeDefined();
  });

  it('keeps what you wrote when you go public, and says who can read it', async () => {
    show();
    type('Name', 'Volleyball Tuesdays');
    type('Description', 'All levels');
    expect(screen.queryByText(/Everyone can read this/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Public' }));
    expect((screen.getByLabelText('Description') as HTMLTextAreaElement).value).toBe('All levels');
    expect(screen.getByText(/Everyone can read this/)).toBeDefined();
    await create();
    expect(createSpace).toHaveBeenCalledWith(expect.objectContaining({ description: 'All levels' }));
    expect(setSpaceVisibility).toHaveBeenCalledWith('new-space', 'public', 'vanier');
  });
});

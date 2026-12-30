// @vitest-environment jsdom
// src/features/spaces/__tests__/SpaceSettingsPage.test.tsx
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfirmProvider } from '@/components/ConfirmDialog';

const me = { userId: 'me', role: 'owner', shareLevel: 'busy', pinned: false, profile: { school: 'vanier' } };
const space = {
  id: 's1',
  name: 'Calc 2 crew',
  kind: 'class',
  description: 'Before the final',
  timezone: 'Europe/Paris',
  membersCanInvite: true,
  visibility: 'private',
  school: null,
};
const reload = vi.fn();
vi.mock('../SpaceLayout', () => ({ useSpace: () => ({ space, members: [me], me, reload }) }));

/** Read where it leaves the app, so nothing between the form and the request can add to it. */
const sent = vi.fn();
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: (table: string) => ({
      update: (row: Record<string, unknown>) => {
        sent(table, row);
        return { eq: () => ({ select: async () => ({ data: [{ id: 's1' }], error: null }) }) };
      },
    }),
  },
}));

const { default: SpaceSettingsPage } = await import('../SpaceSettingsPage');

const show = () =>
  render(
    <MemoryRouter>
      <ConfirmProvider>
        <SpaceSettingsPage />
      </ConfirmProvider>
    </MemoryRouter>,
  );
const saveButton = () => screen.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement;

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('SpaceSettingsPage', () => {
  it('saves a new name without sending a time zone, so the space keeps the one it has', async () => {
    show();
    expect(saveButton().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Calc 2, winter' } });
    await act(async () => void fireEvent.click(saveButton()));

    // Strict, because a `timezone` left undefined would still be a zone somebody meant to send.
    expect(sent.mock.calls).toStrictEqual([
      ['spaces', { name: 'Calc 2, winter', kind: 'class', description: 'Before the final', members_can_invite: true }],
    ]);
    expect(reload).toHaveBeenCalled();
  });

  it('has no time zone to change', () => {
    show();
    expect(screen.queryByText(/time zone/i)).toBeNull();
    expect(screen.queryByRole('combobox')).toBeNull();
  });
});

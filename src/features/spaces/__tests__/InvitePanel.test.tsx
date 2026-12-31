// @vitest-environment jsdom
// src/features/spaces/__tests__/InvitePanel.test.tsx
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

// The search waits before it asks, and one second is short on a busy computer.
configure({ asyncUtilTimeout: 4000 });

const person = (id: string, username: string, displayName: string) => ({ id, username, displayName });
const LUCAS = person('l', 'sirlucasf', 'Lucas Ferland');
const searchProfiles = vi.fn();
const inviteByUsername = vi.fn();
let pending: unknown[];

vi.mock('@/features/friends/useFriends', () => ({ searchProfiles: (...args: unknown[]) => searchProfiles(...args) }));
vi.mock('@/components/Avatar', () => ({ default: () => null }));
vi.mock('@/components/Toast', () => ({ useToast: () => () => {} }));
vi.mock('@/components/ConfirmDialog', () => ({ useConfirm: () => async () => true }));
vi.mock('../api', () => ({
  inviteByUsername: (...args: unknown[]) => inviteByUsername(...args),
  listPendingInvitees: async () => pending,
  listSpaceInvites: async () => [],
}));

const { default: InvitePanel } = await import('../InvitePanel');

function type(text: string) {
  fireEvent.change(screen.getByLabelText('Find by name or username'), { target: { value: text } });
}

beforeEach(() => {
  pending = [];
  searchProfiles.mockReset().mockResolvedValue([LUCAS]);
  inviteByUsername.mockReset().mockResolvedValue(undefined);
  render(
    <InvitePanel space={{ id: 's', name: 'Bio lab' } as never} memberIds={new Set(['m'])} canManageInvites viewerId="me" />
  );
});
afterEach(cleanup);

it('invites a friend found by name', async () => {
  type('Lucas');
  fireEvent.click(await screen.findByRole('button', { name: 'Invite @sirlucasf' }));
  await waitFor(() => expect(inviteByUsername).toHaveBeenCalledWith('s', 'sirlucasf'));
  expect(searchProfiles).toHaveBeenCalledWith('Lucas', 'me');
  await waitFor(() => expect(screen.queryByText('Lucas Ferland')).toBeNull());
});

it('does not offer someone who is already in', async () => {
  searchProfiles.mockResolvedValue([person('m', 'mia', 'Mia Roy')]);
  type('mia');
  expect(await screen.findByText('Already in')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Invite @mia' })).toBeNull();
});

it('says when nobody matches', async () => {
  searchProfiles.mockResolvedValue([]);
  type('zzz');
  expect(await screen.findByText('Nobody found.')).toBeTruthy();
});

it('shows why an invitation failed', async () => {
  inviteByUsername.mockRejectedValue(new Error('This space has 50 pending invitations.'));
  type('Lucas');
  fireEvent.click(await screen.findByRole('button', { name: 'Invite @sirlucasf' }));
  expect(await screen.findByText(/50 pending|Could not send/)).toBeTruthy();
});

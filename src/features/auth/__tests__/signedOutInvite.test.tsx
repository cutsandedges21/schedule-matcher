// @vitest-environment jsdom
// src/features/auth/__tests__/signedOutInvite.test.tsx
//
// What someone without an account sees when they open a link they were sent.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { InvitePreview } from '@/features/spaces/api';

const signIn = vi.fn();
const findProfile = vi.fn();
const invitePhoto = vi.fn();
let answer: () => Promise<InvitePreview>;

vi.mock('../AuthProvider', () => ({ useAuth: () => ({ session: null, profile: null, profileError: false, loading: false }) }));
vi.mock('../signIn', async () => {
  const { peekRedirect } = await import('../redirect');
  return { signInWithGoogle: async () => signIn(peekRedirect()) };
});
vi.mock('@/features/notifications/NotificationsProvider', () => ({ useNotifications: () => ({ refresh: () => {} }) }));
vi.mock('@/features/friends/useFriends', () => ({ findProfileByUsername: findProfile, acceptInvite: vi.fn() }));
vi.mock('@/features/profile/photos', () => ({ invitePhoto, usePhoto: () => null, photoFailed: () => {} }));
vi.mock('@/features/spaces/api', () => ({ previewInvite: () => answer(), joinWithCode: vi.fn() }));
vi.mock('@/components/Toast', () => ({ useToast: () => () => {} }));

const { default: RequireAuth } = await import('../RequireAuth');
const { default: InvitePage } = await import('@/features/friends/InvitePage');
const { default: JoinSpacePage } = await import('@/features/spaces/JoinSpacePage');

const CODE = 'aB3_dE5-fG7hJ9kL1mN2pQ';
function open(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/invite/:username" element={<RequireAuth guests><InvitePage /></RequireAuth>} />
        <Route path="/join/:code" element={<RequireAuth guests><JoinSpacePage /></RequireAuth>} />
        <Route path="/friends" element={<RequireAuth><p>Friends</p></RequireAuth>} />
        <Route path="/login" element={<p>Login screen</p>} />
      </Routes>
    </MemoryRouter>
  );
}
const google = () => screen.findByRole('button', { name: 'Continue with Google' });

beforeEach(() => {
  sessionStorage.clear();
  signIn.mockReset();
  findProfile.mockReset();
  invitePhoto.mockReset().mockResolvedValue(null);
  answer = async () => ({ status: 'valid', spaceId: 's1', name: 'Calc 2 crew', kind: 'class', description: null, memberCount: 6, visibility: 'private' });
});
afterEach(cleanup);

it('shows the space, and comes back to it after Google', async () => {
  open(`/join/${CODE}`);
  expect(await screen.findByRole('heading', { name: 'Calc 2 crew' })).toBeTruthy();
  expect(screen.getByText(/6 people/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Join' })).toBeNull();
  fireEvent.click(await google());
  expect(signIn).toHaveBeenCalledWith(`/join/${CODE}`);
});

it('still lets them in when the space cannot be looked up', async () => {
  answer = async () => {
    throw new Error('offline');
  };
  open(`/join/${CODE}`);
  expect(await screen.findByText('Sign in to see which one.')).toBeTruthy();
  fireEvent.click(await google());
  expect(signIn).toHaveBeenCalledWith(`/join/${CODE}`);
});

it('says so when the link is off, before anyone signs in for nothing', async () => {
  answer = async () => ({ status: 'revoked' });
  open(`/join/${CODE}`);
  expect(await screen.findByText('This invite link was turned off by the space.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Continue with Google' })).toBeNull();
});

it('shows who a friend link is from, and looks nobody up', async () => {
  open('/invite/riley');
  expect(await screen.findByRole('heading', { name: '@riley' })).toBeTruthy();
  fireEvent.click(await google());
  expect(signIn).toHaveBeenCalledWith('/invite/riley');
  expect(findProfile).not.toHaveBeenCalled();
});

it('shows their photo, and initials when there is none or it cannot be asked for', async () => {
  invitePhoto.mockResolvedValue('https://files/riley.jpg');
  open('/invite/riley');
  await waitFor(() => expect(document.querySelector('img')?.getAttribute('src')).toBe('https://files/riley.jpg'));
  expect(invitePhoto).toHaveBeenCalledWith('riley');
  cleanup();
  invitePhoto.mockRejectedValue(new Error('offline'));
  open('/invite/riley');
  expect(await screen.findByText('RI')).toBeTruthy();
  expect(document.querySelector('img')).toBeNull();
  expect(await google()).toBeTruthy();
});

it('does not repeat words that are no username', async () => {
  open('/invite/Win%20a%20prize');
  expect(await screen.findByText('No student with that username.')).toBeTruthy();
  expect(screen.queryByText(/prize/)).toBeNull();
});

it('sends every other page to the login screen as before', () => {
  open('/friends');
  expect(screen.getByText('Login screen')).toBeTruthy();
});

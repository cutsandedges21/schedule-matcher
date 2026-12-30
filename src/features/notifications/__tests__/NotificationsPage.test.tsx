// @vitest-environment jsdom
// src/features/notifications/__tests__/NotificationsPage.test.tsx
//
// The real provider and the real bell around the page, over a pretend server.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

interface Row {
  id: string;
  title: string;
  createdAt: string;
  readAt: string | null;
}
let rows: Row[];
let offline = false;
const notice = (id: string, createdAt: string, readAt: string | null = null) => ({
  id, title: `Notice ${id}`, createdAt, readAt, kind: 'friend_request', body: null, link: '/friends',
});

const PROFILE = { username: 'riley' };
const SESSION = { user: { id: 'me' } };
vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ session: SESSION, profile: PROFILE }) }));
vi.mock('@/lib/push', () => ({ refreshPush: async () => {} }));
vi.mock('@/components/Toast', () => ({ useToast: () => () => {} }));
vi.mock('@/components/Avatar', () => ({ default: () => null }));
vi.mock('../api', () => ({
  syncReminders: async () => {},
  countUnread: async () => rows.filter((r) => !r.readAt).length,
  listNotifications: async () => rows.map((r) => ({ ...r })),
  dismissNotification: async (id: string) => void (rows = rows.filter((r) => r.id !== id)),
  markReadUpTo: async (newest: string) => {
    if (offline) throw new Error('offline');
    rows = rows.map((r) => (r.createdAt <= newest && !r.readAt ? { ...r, readAt: 'now' } : r));
  },
}));

const { NotificationsProvider } = await import('../NotificationsProvider');
const { default: NotificationsPage } = await import('../NotificationsPage');
const { default: UtilityLinks } = await import('@/components/UtilityLinks');
const { forget } = await import('@/lib/remembered');

const bell = () => screen.getByRole('link', { name: /^Notifications/ }).getAttribute('aria-label');
const openApp = () =>
  render(
    <MemoryRouter>
      <NotificationsProvider>
        <UtilityLinks />
        <Routes>
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="*" element={<p>Another screen</p>} />
        </Routes>
      </NotificationsProvider>
    </MemoryRouter>
  );

beforeEach(() => {
  offline = false;
  forget('everything');
  rows = [notice('b', '2026-12-30T12:00:00Z'), notice('a', '2026-12-29T12:00:00Z', 'earlier')];
});
afterEach(cleanup);

it('takes the number off the bell when it is opened, and keeps the new one marked', async () => {
  openApp();
  await waitFor(() => expect(bell()).toBe('Notifications, 1 unread'));
  fireEvent.click(screen.getByRole('link', { name: /^Notifications/ }));
  expect(bell()).toBe('Notifications');
  await waitFor(() => expect(rows.every((r) => r.readAt)).toBe(true));
  await act(async () => {});
  expect(screen.getAllByText('New:')).toHaveLength(1);
  expect(bell()).toBe('Notifications');

  // The next visit it is an old one.
  fireEvent.click(screen.getByRole('link', { name: 'Settings' }));
  fireEvent.click(screen.getByRole('link', { name: 'Notifications' }));
  await screen.findByText('Notice b');
  await act(async () => {});
  expect(screen.queryByText('New:')).toBeNull();
});

it('shows and reads one that arrives while it is open', async () => {
  openApp();
  fireEvent.click(await screen.findByRole('link', { name: 'Notifications, 1 unread' }));
  await waitFor(() => expect(rows.every((r) => r.readAt)).toBe(true));
  await act(async () => {});
  rows = [notice('c', '2026-12-30T13:00:00Z'), ...rows];
  await act(async () => void window.dispatchEvent(new Event('focus')));
  await screen.findByText('Notice c');
  await waitFor(() => expect(rows.every((r) => r.readAt)).toBe(true));
  await waitFor(() => expect(bell()).toBe('Notifications'));
});

it('puts the number back when the server could not be told', async () => {
  offline = true;
  openApp();
  fireEvent.click(await screen.findByRole('link', { name: 'Notifications, 1 unread' }));
  await waitFor(() => expect(bell()).toBe('Notifications, 1 unread'));
  expect(screen.getByText('Notice b')).toBeTruthy();
});

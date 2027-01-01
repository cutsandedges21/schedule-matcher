// @vitest-environment jsdom
// src/features/tour/__tests__/TourHost.test.tsx
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useEffect } from 'react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { pretending } from '@/lib/pretend';

let auth: { session: object | null; profile: object | null; loading: boolean };
vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => auth }));
const hasCoursework = vi.fn(async () => true);
vi.mock('@/features/coursework/api', () => ({ hasCoursework: () => hasCoursework() }));
const prepare = vi.fn((_profile: object, _omnivox: boolean, _at: string) => ({ week: {}, pretend: { now: 5, answer: () => null } }));
vi.mock('../Tour', () => ({
  prepare: (profile: object, omnivox: boolean, at: string) => prepare(profile, omnivox, at),
  pathOf: (_week: object, at: string) => (at === 'friends' ? '/friends' : '/'),
  default: ({ startAt, onAt, onReset, onEnd }: { startAt: string; onAt: (at: string) => void; onReset: () => void; onEnd: (to: string) => void }) => (
    <div>
      <p>Tour at {startAt}</p>
      <button onClick={() => onAt('friends')}>Next</button>
      <button onClick={onReset}>Reset</button>
      <button onClick={() => onEnd('/upload')}>End</button>
    </div>
  ),
}));
const { TourHost, useTour } = await import('../TourHost');

let mounts = 0;
/** What the app's screens saw when they were loaded. */
let sawExample: boolean[] = [];
function App() {
  const tour = useTour();
  const { pathname } = useLocation();
  useEffect(() => {
    mounts += 1;
    sawExample.push(pretending() !== null);
  }, []);
  return (
    <>
      <p>App at {pathname}</p>
      <button onClick={() => void tour!.start({ returnTo: '/settings', fresh: false })}>Start</button>
    </>
  );
}
/** New elements every time, so that drawing it again asks who is signed in again. */
const tree = () => (
  <MemoryRouter initialEntries={['/settings']}>
    <TourHost>
      <App />
    </TourHost>
  </MemoryRouter>
);
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  auth = { session: {}, profile: {}, loading: false };
  mounts = 0;
  sawExample = [];
  sessionStorage.clear();
  prepare.mockClear();
});
afterEach(cleanup);

it('loads the screens again with the example, and once more with the real thing', async () => {
  render(tree());
  press('Start');
  await screen.findByText('Tour at welcome');
  // The router moves a moment after the tour is there.
  await screen.findByText('App at /');
  expect(pretending()).not.toBeNull();

  press('End');
  expect(screen.queryByText(/^Tour at/)).toBeNull();
  expect(screen.getByText('App at /upload')).toBeTruthy();
  expect(pretending()).toBeNull();
  expect(sessionStorage.getItem('sm:tour')).toBeNull();
  expect(sawExample).toEqual([false, true, false]);
});

it('loads the screens again to undo what a stop opened', async () => {
  render(tree());
  press('Start');
  await screen.findByText('Tour at welcome');
  press('Reset');
  expect(mounts).toBe(3);
});

it('carries on after a reload without showing the real app first', async () => {
  render(tree());
  press('Start');
  await screen.findByText('Tour at welcome');
  press('Next');
  cleanup();
  sawExample = [];

  auth.loading = true;
  const { rerender } = render(tree());
  expect(screen.queryByText(/^App at/)).toBeNull();
  auth = { ...auth, loading: false };
  rerender(tree());
  await screen.findByText('Tour at friends');
  await screen.findByText('App at /friends');
  expect(sawExample).toEqual([true]);
  press('End');
});

it('gives up when nobody is signed in', async () => {
  sessionStorage.setItem('sm:tour', JSON.stringify({ at: 'friends', returnTo: '/', fresh: false }));
  auth = { session: null, profile: null, loading: false };
  render(tree());
  await screen.findByText('App at /settings');
  expect(sessionStorage.getItem('sm:tour')).toBeNull();
  expect(pretending()).toBeNull();
});

it('ends when they are signed out in another tab', async () => {
  const { rerender } = render(tree());
  press('Start');
  await screen.findByText('Tour at welcome');
  auth = { session: null, profile: null, loading: false };
  rerender(tree());
  await waitFor(() => expect(screen.queryByText(/^Tour at/)).toBeNull());
  expect(pretending()).toBeNull();
});

it('asks the real app whether they have Omnivox, also after a reload, and goes on without an answer', async () => {
  hasCoursework.mockImplementationOnce(async () => {
    expect(pretending()).toBeNull();
    return true;
  });
  render(tree());
  press('Start');
  await screen.findByText('Tour at welcome');
  expect(prepare).toHaveBeenLastCalledWith({}, true, 'welcome');
  press('Next');
  cleanup();
  render(tree());
  await screen.findByText('Tour at friends');
  expect(prepare).toHaveBeenLastCalledWith({}, true, 'friends');
  press('End');

  hasCoursework.mockRejectedValueOnce(new Error('offline'));
  press('Start');
  await screen.findByText('Tour at welcome');
  expect(prepare).toHaveBeenLastCalledWith({}, false, 'welcome');
  press('End');
});

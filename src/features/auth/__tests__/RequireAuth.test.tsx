// @vitest-environment jsdom
// src/features/auth/__tests__/RequireAuth.test.tsx
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Suspense, useEffect, useReducer } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

let profile: { id: string; username: string; school: string | null };
const redraw = new Set<() => void>();
const saveSchool = vi.fn(async (_id: string, _school: string) => {});

vi.mock('../AuthProvider', () => ({
  useAuth: () => {
    const [, bump] = useReducer((n: number) => n + 1, 0);
    useEffect(() => {
      redraw.add(bump);
      return () => void redraw.delete(bump);
    }, []);
    return {
      session: { user: { id: profile.id } },
      profile,
      profileError: false,
      loading: false,
      patchProfile: (patch: object) => {
        profile = { ...profile, ...patch };
        redraw.forEach((again) => again());
      },
    };
  },
}));
vi.mock('@/features/school/api', () => ({ saveSchool: (id: string, school: string) => saveSchool(id, school) }));

vi.mock('@/features/legal/AcceptDocuments', async () => {
  const { rememberAccepted } = await import('@/features/legal/acceptance');
  return {
    default: ({ older, onDone }: { older?: boolean; onDone: () => void }) => (
      <button
        onClick={() => {
          rememberAccepted(profile.id);
          onDone();
        }}
      >
        Accept{older && ' the new ones'}
      </button>
    ),
  };
});

const { default: RequireAuth } = await import('../RequireAuth');
const { rememberAccepted } = await import('@/features/legal/acceptance');
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const NOT_HERE = 'My college isn’t here';
let people = 0;

function openApp() {
  render(
    <MemoryRouter>
      <Suspense>
        <RequireAuth>
          <p>Home screen</p>
        </RequireAuth>
      </Suspense>
    </MemoryRouter>
  );
}

beforeEach(() => {
  localStorage.clear();
  saveSchool.mockReset().mockResolvedValue(undefined);
  profile = { id: `person-${++people}`, username: 'riley', school: null };
  rememberAccepted(profile.id);
});
afterEach(cleanup);

it('asks an account without a college, then opens the app', async () => {
  openApp();
  expect(screen.queryByText('Home screen')).toBeNull();
  press('Continue');
  expect(screen.getByRole('alert').textContent).toBe('Pick your college to continue.');
  press('Dawson');
  press('Continue');
  expect(await screen.findByText('Home screen')).toBeTruthy();
  expect(saveSchool).toHaveBeenCalledWith(profile.id, 'dawson');
});

it.each(['vanier', 'john-abbott'])('does not ask someone at %s', (school) => {
  profile.school = school;
  openApp();
  expect(screen.getByText('Home screen')).toBeTruthy();
});

it('stays, and says why, when saving fails', async () => {
  saveSchool.mockRejectedValue(new Error('Could not save your school.'));
  openApp();
  press('Vanier');
  press('Continue');
  await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/Could not save/));
  expect(screen.queryByText('Home screen')).toBeNull();
});

it('lets someone at another college in, and does not ask twice', () => {
  openApp();
  press(NOT_HERE);
  expect(screen.getByText('Home screen')).toBeTruthy();
  expect(saveSchool).not.toHaveBeenCalled();
  cleanup();
  openApp();
  expect(screen.getByText('Home screen')).toBeTruthy();
});

it('asks the next person on the same phone', () => {
  openApp();
  press(NOT_HERE);
  cleanup();
  profile = { id: `person-${++people}`, username: 'sam', school: null };
  rememberAccepted(profile.id);
  openApp();
  expect(screen.getByText('Which college are you at?')).toBeTruthy();
});

it('has an account from before accept the documents, before anything else', async () => {
  localStorage.clear();
  profile = { id: `person-${++people}`, username: 'riley', school: null };
  openApp();
  fireEvent.click(await screen.findByRole('button', { name: 'Accept the new ones' }));
  expect(await screen.findByText('Which college are you at?')).toBeTruthy();
  cleanup();
  openApp();
  expect(screen.getByText('Which college are you at?')).toBeTruthy();
});

// @vitest-environment jsdom
// src/features/auth/__tests__/OnboardingPage.test.tsx
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const insert = vi.fn(async (_row: Record<string, unknown>) => ({ error: null }));
/** Usernames that are somebody's, and whose. */
let taken: Record<string, string> = {};
const maybeSingle = (value: string) => async () => ({ data: taken[value] ? { id: taken[value] } : null, error: null });

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({ insert, select: () => ({ eq: (_column: string, value: string) => ({ maybeSingle: maybeSingle(value) }) }) }),
  },
}));
const start = vi.fn();
let tour: { start: typeof start; preload: () => void } | null = null;
vi.mock('@/features/tour/TourHost', () => ({ useTour: () => tour }));
let installed = true;
let needsReload = false;
vi.mock('@/lib/installPrompt', () => ({ isStandalone: () => installed }));
vi.mock('@/lib/appIcon', async (real) => ({ ...(await real<object>()), iconNeedsReload: () => needsReload }));
vi.mock('@/lib/staySignedIn', () => ({ useSignInCode: () => null, newCopyStaysIn: () => false }));
vi.mock('@/components/InstallInstructions', () => ({ default: () => <p>The steps</p> }));
vi.mock('../AuthProvider', () => ({
  useAuth: () => ({ session: { user: { id: 'me', user_metadata: {} } }, refreshProfile: async () => {} }),
}));
let accepts = true;
vi.mock('@/features/legal/AcceptDocuments', async () => {
  const { useEffect } = await import('react');
  return {
    default: ({ onDone }: { onDone: () => void }) => {
      useEffect(() => {
        if (accepts) onDone();
      }, [onDone]);
      return <p>The documents</p>;
    },
  };
});
vi.mock('../AboutIntro', () => ({ default: ({ onDone }: { onDone: () => void }) => <button onClick={onDone}>Next</button> }));
vi.mock('../IntroQuestions', () => ({ default: ({ onDone }: { onDone: () => void }) => <button onClick={onDone}>Done</button> }));

const { default: OnboardingPage } = await import('../OnboardingPage');
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

const open = () =>
  render(
    <MemoryRouter>
      <OnboardingPage />
    </MemoryRouter>,
  );
function openAtUsername() {
  open();
  press('Next');
  press('Done');
}

beforeEach(() => {
  insert.mockClear();
  installed = true;
  needsReload = false;
  accepts = true;
  taken = {};
  tour = null;
  start.mockClear();
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('opens nothing before the documents are accepted, however far they were', () => {
  accepts = false;
  sessionStorage.setItem('sm:onboarding-step', 'username');
  open();
  expect(screen.getByText('The documents')).toBeTruthy();
  expect(screen.queryByLabelText('Username')).toBeNull();
  cleanup();
  accepts = true;
  open();
  expect(screen.getByLabelText('Username')).toBeTruthy();
});

it('makes no account without a college', () => {
  openAtUsername();
  fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'moss_b21' } });
  press('Finish');
  expect(screen.getByRole('alert').textContent).toBe('Pick your college to finish.');
  expect(insert).not.toHaveBeenCalled();
});

it('saves the college, which a second tap does not take away', async () => {
  openAtUsername();
  press('Finish');
  press('Vanier');
  expect(screen.queryByRole('alert')).toBeNull();
  press('Vanier');
  fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'moss_b21' } });
  press('Finish');
  await waitFor(() => expect(insert).toHaveBeenCalledTimes(1));
  expect(insert.mock.calls[0][0]).toMatchObject({ username: 'moss_b21', school: 'vanier' });
});

const phone = (userAgent: string) => vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);

it('asks a phone for the icon before the app is added, and only once', () => {
  installed = false;
  phone('Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X)');
  open();
  expect(screen.queryByText('The steps')).toBeNull();
  expect(screen.getAllByRole('radio')).toHaveLength(3);
  press('Continue');
  expect(screen.getByText('The steps')).toBeTruthy();
  cleanup();
  open();
  expect(screen.getByText('The steps')).toBeTruthy();
});

it('says nothing about a home screen on a computer', () => {
  installed = false;
  phone('Mozilla/5.0 (Windows NT 10.0; Win64; x64)');
  open();
  expect(screen.queryByText('The steps')).toBeNull();
  expect(screen.queryAllByRole('radio')).toHaveLength(0);
  expect(screen.getByRole('button', { name: 'Next' })).toBeTruthy();
});

it('carries on after a reload, and past the first two steps once it is installed', () => {
  installed = false;
  phone('Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X)');
  open();
  press('Continue');
  cleanup();
  installed = true;
  open();
  press('Next');
  cleanup();
  open();
  expect(screen.getByRole('button', { name: 'Done' })).toBeTruthy();
});

it('says a username is taken while it is typed, and lets a free one through', async () => {
  taken = { riley: 'somebody', mine: 'me' };
  openAtUsername();
  press('Vanier');
  const type = (value: string) => fireEvent.change(screen.getByLabelText('Username'), { target: { value } });
  type('Riley');
  await screen.findByText('That username is taken. Try another.');
  press('Finish');
  expect(insert).not.toHaveBeenCalled();

  type('riley2');
  expect(screen.queryByText('That username is taken. Try another.')).toBeNull();
  await screen.findByText('Nobody has that one yet.');
  // Saved by an earlier try that never got the answer.
  type('mine');
  await screen.findByText('Nobody has that one yet.');
});

it('takes the complaint away as soon as they fix it', () => {
  openAtUsername();
  press('Finish');
  expect(screen.getByText('At least 3 characters')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'm' } });
  expect(screen.queryByText('At least 3 characters')).toBeNull();
});

it('hands over to the tutorial, with the link they came for', async () => {
  tour = { start, preload: () => {} };
  sessionStorage.setItem('schedule-matcher:pending-redirect', '/invite/riley');
  openAtUsername();
  press('Vanier');
  fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'moss_b21' } });
  press('Finish');
  await waitFor(() => expect(start).toHaveBeenCalledWith({ returnTo: '/invite/riley', fresh: true }));
  expect(sessionStorage.getItem('sm:onboarding-step')).toBeNull();
});

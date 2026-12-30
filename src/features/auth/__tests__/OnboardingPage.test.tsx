// @vitest-environment jsdom
// src/features/auth/__tests__/OnboardingPage.test.tsx
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const insert = vi.fn(async (_row: Record<string, unknown>) => ({ error: null }));

vi.mock('@/lib/supabase', () => ({ supabase: { from: () => ({ insert }) } }));
let installed = true;
let needsReload = false;
vi.mock('@/lib/installPrompt', () => ({ isStandalone: () => installed }));
vi.mock('@/lib/appIcon', async (real) => ({ ...(await real<object>()), iconNeedsReload: () => needsReload }));
vi.mock('@/lib/staySignedIn', () => ({ useSignInCode: () => null, newCopyStaysIn: () => false }));
vi.mock('@/components/InstallInstructions', () => ({ default: () => <p>The steps</p> }));
vi.mock('../AuthProvider', () => ({
  useAuth: () => ({ session: { user: { id: 'me', user_metadata: {} } }, refreshProfile: async () => {} }),
}));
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
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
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

it('goes straight to the steps on a computer', () => {
  installed = false;
  phone('Mozilla/5.0 (Windows NT 10.0; Win64; x64)');
  open();
  expect(screen.getByText('The steps')).toBeTruthy();
});

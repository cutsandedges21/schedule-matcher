// @vitest-environment jsdom
// src/features/auth/__tests__/OnboardingPage.test.tsx
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const insert = vi.fn(async (_row: Record<string, unknown>) => ({ error: null }));

vi.mock('@/lib/supabase', () => ({ supabase: { from: () => ({ insert }) } }));
vi.mock('@/lib/installPrompt', () => ({ isStandalone: () => true }));
vi.mock('../AuthProvider', () => ({
  useAuth: () => ({ session: { user: { id: 'me', user_metadata: {} } }, refreshProfile: async () => {} }),
}));
vi.mock('../AboutIntro', () => ({ default: ({ onDone }: { onDone: () => void }) => <button onClick={onDone}>Next</button> }));
vi.mock('../IntroQuestions', () => ({ default: ({ onDone }: { onDone: () => void }) => <button onClick={onDone}>Done</button> }));

const { default: OnboardingPage } = await import('../OnboardingPage');
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  insert.mockClear();
  render(
    <MemoryRouter>
      <OnboardingPage />
    </MemoryRouter>,
  );
  press('Next');
  press('Done');
});
afterEach(cleanup);

it('makes no account without a college', () => {
  fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'moss_b21' } });
  press('Finish');
  expect(screen.getByRole('alert').textContent).toBe('Pick your college to finish.');
  expect(insert).not.toHaveBeenCalled();
});

it('saves the college, which a second tap does not take away', async () => {
  press('Finish');
  press('Vanier');
  expect(screen.queryByRole('alert')).toBeNull();
  press('Vanier');
  fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'moss_b21' } });
  press('Finish');
  await waitFor(() => expect(insert).toHaveBeenCalledTimes(1));
  expect(insert.mock.calls[0][0]).toMatchObject({ username: 'moss_b21', school: 'vanier' });
});

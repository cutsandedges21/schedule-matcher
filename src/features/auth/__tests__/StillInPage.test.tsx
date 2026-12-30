// @vitest-environment jsdom
// src/features/auth/__tests__/StillInPage.test.tsx
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const signOut = vi.fn(async (_options: object) => ({ error: null }));
vi.mock('@/lib/supabase', () => ({ supabase: { auth: { signOut: (options: object) => signOut(options) } } }));
vi.mock('@/components/Avatar', () => ({ default: () => null }));

const { default: StillInPage } = await import('../StillInPage');
const { asksWho } = await import('@/lib/staySignedIn');
const onDone = vi.fn();
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  signOut.mockClear();
  onDone.mockClear();
  localStorage.setItem('sm:still-in', '1');
  render(<StillInPage session={{ user: { email: 'moss@example.test' } } as never} profile={{ username: 'moss_b21' } as never} onDone={onDone} />);
});
afterEach(cleanup);

it('says who is signed in, and does not ask again', () => {
  expect(screen.getByText('@moss_b21')).toBeTruthy();
  press('Continue');
  expect(onDone).toHaveBeenCalled();
  expect(asksWho()).toBe(false);
  expect(signOut).not.toHaveBeenCalled();
});

it('signs only this copy out for someone else', async () => {
  press('That’s not me');
  await waitFor(() => expect(onDone).toHaveBeenCalled());
  expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
  expect(asksWho()).toBe(false);
});

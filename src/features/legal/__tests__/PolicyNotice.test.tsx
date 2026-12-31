// @vitest-environment jsdom
// src/features/legal/__tests__/PolicyNotice.test.tsx
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

let session: { user: { created_at: string } } | null;
vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ session }) }));
const { default: PolicyNotice } = await import('../PolicyNotice');

const show = () =>
  render(
    <MemoryRouter>
      <PolicyNotice />
    </MemoryRouter>,
  );
const title = () => screen.queryByText('The privacy policy and the terms changed');

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('PolicyNotice', () => {
  it('shows once to someone who was here before, with a way to read it', () => {
    session = { user: { created_at: '2026-09-01T12:00:00Z' } };
    show();
    expect(title()).not.toBeNull();
    expect(screen.getByRole('link', { name: 'Policy' }).getAttribute('href')).toBe('/privacy');
    expect(screen.getByRole('link', { name: 'Terms' }).getAttribute('href')).toBe('/terms');
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(title()).toBeNull();
    cleanup();
    show();
    expect(title()).toBeNull();
  });

  it('says nothing to someone who signed up under the new wording, or not at all', () => {
    session = { user: { created_at: '2027-02-01T12:00:00Z' } };
    show();
    expect(title()).toBeNull();
    cleanup();
    session = null;
    show();
    expect(title()).toBeNull();
  });
});

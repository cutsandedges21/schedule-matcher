// @vitest-environment jsdom
// src/features/auth/__tests__/CustomizationPage.test.tsx
import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Profile } from '@/domain/types';

const TESTER = 'schedulematcher.info@gmail.com';
let email = TESTER;
let start: string | null = null;

/** Every write, with a handle to let it succeed or fail when the test says so. */
let writes: { values: unknown; finish: (ok: boolean) => void }[] = [];

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({
      update: (values: unknown) => ({
        eq: () =>
          new Promise((resolve) => {
            writes.push({ values, finish: (ok) => resolve({ error: ok ? null : { message: 'offline' } }) });
          }),
      }),
    }),
  },
}));

vi.mock('../AuthProvider', () => ({
  useAuth: () => {
    const [profile, setProfile] = useState<Partial<Profile>>({ id: 'me', username: 'riley', school: 'vanier', banner: start });
    return {
      session: { user: { id: 'me', email } },
      profile,
      patchProfile: (patch: Partial<Profile>) => setProfile((current) => ({ ...current, ...patch })),
    };
  },
}));

const { default: CustomizationPage } = await import('../CustomizationPage');

function open(as: string, banner: string | null) {
  email = as;
  start = banner;
  writes = [];
  render(
    <MemoryRouter>
      <CustomizationPage />
    </MemoryRouter>
  );
}
const pick = (name: string) => act(async () => void fireEvent.click(screen.getByRole('radio', { name })));
const finish = (index: number, ok: boolean) => act(async () => writes[index].finish(ok));
const picked = () => screen.getAllByRole<HTMLInputElement>('radio').filter((r) => r.checked).map((r) => r.getAttribute('aria-label'));

afterEach(cleanup);

describe('CustomizationPage', () => {
  it('offers the banner and nothing else, and saves only that', async () => {
    open(TESTER, null);
    expect(screen.getAllByRole('group')).toHaveLength(1);
    expect(screen.getAllByRole('radio')).toHaveLength(25);
    expect(picked()).toEqual(['None']);

    await pick('Cobalt');
    expect(picked()).toEqual(['Cobalt']);
    expect(writes.map((w) => w.values)).toEqual([{ banner: 'hue-210' }]);

    await pick('None');
    expect(writes[1].values).toEqual({ banner: null });
  });

  it('goes back to the saved banner when a save fails, and says so', async () => {
    open(TESTER, 'hue-120');
    await pick('Red');
    await finish(0, true);
    await pick('Blue');
    await finish(1, false);
    expect(picked()).toEqual(['Red']);
    expect(screen.getByRole('alert').textContent).toMatch(/Could not save/);
  });

  // Trying colours on a bad connection: neither of these was ever saved.
  it('does not settle on a banner that was never saved', async () => {
    open(TESTER, 'hue-120');
    await pick('Red');
    await pick('Blue');
    await finish(0, false);
    expect(picked()).toEqual(['Blue']);
    await finish(1, false);
    expect(picked()).toEqual(['Green']);
  });

  it('keeps a banner from before the wheel pickable', async () => {
    open(TESTER, 'dusk');
    expect(picked()).toEqual(['Dusk']);
    await pick('Red');
    await pick('Dusk');
    expect(writes.at(-1)?.values).toEqual({ banner: 'dusk' });
  });

  it('shows everyone else what is coming, with nothing to pick', () => {
    open('someone.else@gmail.com', null);
    expect(screen.getByText('Banners are coming soon.')).toBeDefined();
    expect(screen.getAllByText('@riley')).toHaveLength(2);
    expect(screen.queryByRole('radio')).toBeNull();
  });
});

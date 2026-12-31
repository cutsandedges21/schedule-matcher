// src/features/coursework/__tests__/api.test.ts
import { beforeEach, expect, it, vi } from 'vitest';

let row: Record<string, unknown> | null;
const calls: string[] = [];
let refused: { message: string } | null;
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: (table: string) => ({
      select: () => ({
        maybeSingle: async () => ({ data: row, error: null }),
        order: async () => {
          calls.push(table);
          return { data: [], error: null };
        },
      }),
    }),
    rpc: async (name: string) => {
      calls.push(name);
      return { data: null, error: refused };
    },
    functions: {
      invoke: async (name: string, { body }: { body: { action: string } }) => {
        calls.push(`${name} ${body.action}`);
        return { data: { url: 'https://box.example', ticket: 't' }, error: null };
      },
    },
  },
}));
const { loadCoursework, startConnecting } = await import('../api');

beforeEach(() => {
  calls.length = 0;
  refused = null;
  row = { enabled: true, status: 'ok', last_ok_at: '2027-02-17T15:00:00Z', hidden: ['event'], schedule: null, schedule_new: false };
});

it('is nothing for a student who was never given it', async () => {
  row = null;
  expect(await loadCoursework()).toBeNull();
});

it('is as new for a student who removed it, so they can log in again', async () => {
  // The day of the last login outlives a removal.
  row = { ...row, enabled: false, status: 'error' };
  expect(await loadCoursework()).toEqual({ sync: { status: 'ok', lastOkAt: null, hidden: ['event'] }, items: [], schedule: null });
  expect(calls).toEqual([]);
});

it('switches it on before asking for the login, which is refused to someone who is off', async () => {
  expect(await startConnecting()).toEqual({ url: 'https://box.example', ticket: 't' });
  expect(calls).toEqual(['connect_coursework', 'omnivox-connect connect']);
});

it('does not ask for the login when that failed', async () => {
  refused = { message: 'coursework_not_enabled' };
  await expect(startConnecting()).rejects.toThrow('Could not open the Omnivox login. Try again.');
  expect(calls).toEqual(['connect_coursework']);
});

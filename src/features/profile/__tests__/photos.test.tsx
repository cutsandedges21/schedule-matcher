// @vitest-environment jsdom
// src/features/profile/__tests__/photos.test.tsx
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

interface Row {
  id: string;
  username: string;
  avatar_url: string | null;
}
const BASE = 'https://project.example/storage/v1/object/public/avatars/';
const file = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}.jpg`;

let rows: Row[];
let fails: boolean;
let asked: string[][];
/** Holds the answers back until called, for the tests about order. */
let gate: Promise<void> | null;

vi.mock('@/lib/supabase', () => ({
  supabase: {
    storage: { from: () => ({ getPublicUrl: (path: string) => ({ data: { publicUrl: BASE + path } }) }) },
    from: () => ({
      select: () => ({
        in: (_column: string, names: string[]) => ({
          like: async () => {
            asked.push(names);
            const answer = rows.filter((row) => names.includes(row.username));
            await gate;
            return fails ? { data: null, error: { message: 'no' } } : { data: answer, error: null };
          },
        }),
      }),
    }),
  },
}));

// A fresh store for every test: it lives as long as the page does.
let Avatar: typeof import('@/components/Avatar').default;
let store: typeof import('../photos');
beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  rows = [
    { id: 'id-r', username: 'riley', avatar_url: `${BASE}id-r/${file(1)}` },
    { id: 'id-g', username: 'gina', avatar_url: 'https://lh3.googleusercontent.com/avatars/photo.jpg' },
  ];
  fails = false;
  asked = [];
  gate = null;
  store = await import('../photos');
  Avatar = (await import('@/components/Avatar')).default;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const wait = (ms = 50) => act(() => vi.advanceTimersByTimeAsync(ms));
const img = () => document.querySelector('img');
const loadIt = () => fireEvent.load(img()!);

describe('looking photos up', () => {
  it('asks once for a whole page of people, and not again for the next page', async () => {
    const page = (
      <>
        {['riley', 'noah_v', 'riley', 'gina', '?', 'former member'].map((name, i) => (
          <Avatar key={i} username={name} />
        ))}
      </>
    );
    const first = render(page);
    await wait();
    expect(asked).toEqual([['riley', 'noah_v', 'gina']]);

    first.unmount();
    render(page);
    await wait();
    expect(asked).toHaveLength(1);
  });

  it('splits a very long list, and asks again once an answer is old', async () => {
    const crowd = Array.from({ length: 150 }, (_, i) => <Avatar key={i} username={`student_${i}`} />);
    const first = render(<>{crowd}</>);
    await wait();
    expect(asked.map((names) => names.length)).toEqual([100, 50]);

    first.unmount();
    await wait(6 * 60_000);
    render(<Avatar username="student_1" />);
    await wait();
    expect(asked[2]).toEqual(['student_1']);
  });

  it('keeps to initials when the lookup fails', async () => {
    fails = true;
    const { container } = render(<Avatar username="riley" />);
    await wait();
    expect(container.textContent).toBe('RI');
    expect(img()).toBeNull();
  });

  it('does not let a slow answer undo a photo the student just changed', async () => {
    let open = () => {};
    gate = new Promise((resolve) => (open = resolve));
    render(<Avatar username="riley" />);
    await wait();
    act(() => store.rememberPhoto('riley', `${BASE}id-r/${file(2)}`));
    open();
    await wait();
    expect(img()?.getAttribute('src')).toBe(`${BASE}id-r/${file(2)}`);
  });
});

describe('which addresses count', () => {
  it('only our own bucket, in that student’s own folder', () => {
    const own = `${BASE}id-r/${file(1)}`;
    expect(store.ownPhotoUrl('id-r', own)).toBe(own);
    for (const other of [
      null,
      'https://lh3.googleusercontent.com/a/photo.jpg',
      `https://evil.example/avatars/id-r/${file(1)}`,
      `${BASE}id-other/${file(1)}`,
      `${BASE}id-r/${file(1)}?spy=1`,
      `${BASE}id-r/../id-other/${file(1)}`,
    ]) {
      expect(store.ownPhotoUrl('id-r', other)).toBeNull();
    }
  });
});

describe('Avatar', () => {
  it('shows initials until the photo has loaded', async () => {
    const { container } = render(<Avatar username="riley" />);
    expect(container.textContent).toBe('RI');
    await wait();
    expect(container.textContent).toBe('RI');
    loadIt();
    expect(container.textContent).toBe('');
    expect(img()?.className).not.toContain('invisible');
  });

  it('goes back to initials when the photo is gone, and asks once for a new one', async () => {
    const { container } = render(<Avatar username="riley" />);
    await wait();
    fireEvent.error(img()!);
    expect(container.textContent).toBe('RI');
    await wait();
    expect(asked).toHaveLength(2);
    // Still the same dead address: no picture, and no asking forever.
    expect(img()).toBeNull();
    await wait(1000);
    expect(asked).toHaveLength(2);
  });

  it('never shows one person’s photo under another’s name', async () => {
    const { container, rerender } = render(<Avatar username="riley" />);
    await wait();
    loadIt();
    rerender(<Avatar username="noah_v" />);
    expect(container.textContent).toBe('NO');
    expect(img()).toBeNull();
  });
});

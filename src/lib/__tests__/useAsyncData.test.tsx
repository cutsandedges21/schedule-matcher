// @vitest-environment jsdom
// src/lib/__tests__/useAsyncData.test.tsx
import { useLayoutEffect } from 'react';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { recall, remember, rememberFor, type RememberedKey } from '../remembered';
import { useAsyncData } from '../useAsyncData';

function later<T>() {
  let answer!: (value: T) => void;
  let fail!: (error: Error) => void;
  const promise = new Promise<T>((resolve, reject) => { answer = resolve; fail = reject; });
  return { promise, answer: (v: T) => act(async () => answer(v)), fail: () => act(async () => fail(new Error('offline'))) };
}

beforeEach(() => rememberFor('riley'));
afterEach(() => { cleanup(); rememberFor(null); });

describe('opening a screen again', () => {
  it('starts with what it last showed, then updates', async () => {
    const first = later<string>();
    const visit = renderHook(() => useAsyncData(() => first.promise, [], '', 'tasks:mine'));
    expect(visit.result.current.loading).toBe(true);
    await first.answer('one task');
    visit.unmount();

    const second = later<string>();
    const seen: boolean[] = [];
    const again = renderHook(() => {
      const data = useAsyncData(() => second.promise, [], '', 'tasks:mine');
      seen.push(data.loading);
      return data;
    });
    expect(again.result.current.data).toBe('one task');
    await second.answer('two tasks');
    expect(again.result.current.data).toBe('two tasks');
    expect(seen).not.toContain(true);
  });

  it('waits again without a key', async () => {
    const first = later<string>();
    const visit = renderHook(() => useAsyncData(() => first.promise, []));
    await first.answer('saved');
    visit.unmount();
    expect(renderHook(() => useAsyncData(() => later<string>().promise, [])).result.current.loading).toBe(true);
  });

  it('keeps what it had, and says so, when the check fails', async () => {
    remember('tasks:mine', 'one task');
    const check = later<string>();
    const { result } = renderHook(() => useAsyncData(() => check.promise, [], '', 'tasks:mine'));
    await check.fail();
    expect(result.current).toMatchObject({ data: 'one task', loading: false, error: 'offline' });
  });

  it('does not let the check undo something changed since', async () => {
    remember('tasks:mine', 'to do');
    const check = later<string>();
    const { result } = renderHook(() => useAsyncData(() => check.promise, [], '', 'tasks:mine'));
    act(() => result.current.setData('done'));
    await check.answer('to do');
    expect(result.current.data).toBe('done');
    expect(recall('tasks:mine')).toBe('done');
  });
});

describe('going from one friend to another', () => {
  const open = (load: (key: string) => Promise<string>) => {
    const frames: (string | undefined)[] = [];
    const hook = renderHook(
      ({ key }: { key: RememberedKey }) => {
        const data = useAsyncData(() => load(key), [key], '', key);
        // Only what reaches the screen: React throws away a render that corrects itself.
        useLayoutEffect(() => { frames.push(`${key} ${data.loading ? 'waiting' : data.data}`); });
        return data;
      },
      { initialProps: { key: 'friends:noah' as RememberedKey } }
    );
    return { ...hook, frames };
  };

  it('never shows the first one as the second', async () => {
    remember('friends:noah', 'Noah');
    remember('friends:zoe', 'Zoe');
    const { rerender, frames } = open(() => new Promise(() => {}));
    rerender({ key: 'friends:zoe' });
    rerender({ key: 'friends:amelie' });
    expect(new Set(frames)).toEqual(new Set(['friends:noah Noah', 'friends:zoe Zoe', 'friends:amelie waiting']));
  });
});

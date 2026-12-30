// src/lib/useHandOver.ts
import { useLayoutEffect, useRef } from 'react';
import { arrive } from '@/lib/arrive';

/** Whatever takes this element's place comes in the way a new screen does. */
export function useHandOver<T extends HTMLElement>() {
  const box = useRef<T>(null);

  useLayoutEffect(() => {
    const leaving = box.current!;
    return () => {
      const { parentElement: parent, previousElementSibling: before, nextElementSibling: after } = leaving;
      // Still before the next paint, once what replaces this is in the page.
      queueMicrotask(() => {
        if (leaving.isConnected || !parent?.isConnected) return;
        const arrived: Element[] = [];
        let next = before ? before.nextElementSibling : parent.firstElementChild;
        for (; next && next !== after; next = next.nextElementSibling) arrived.push(next);
        arrive(arrived);
      });
    };
  }, []);

  return box;
}

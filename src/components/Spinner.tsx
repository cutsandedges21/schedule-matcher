import { useLayoutEffect, useRef } from 'react';
import { arrive } from '@/lib/arrive';

/**
 * Waiting for something that has to come from the server.
 *
 * Nearly every wait is over in a blink, and a spinner that shows up only to
 * vanish is worse than the wait. So for the first half second there is nothing
 * to see (`animate-late`), and whatever takes its place comes in the way a new
 * screen does.
 *
 * Full-screen by default — the original use, a whole page waiting on its data.
 * `inline` is for a section of a page that loads on its own (a tab inside a
 * Space, a dashboard card), where taking over the screen would hide the parts
 * that already arrived.
 */
export default function Spinner({ label, inline = false }: { label?: string; inline?: boolean }) {
  const box = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const waiting = box.current!;
    return () => {
      const { parentElement: parent, previousElementSibling: before, nextElementSibling: after } = waiting;
      // Still before the next paint, once what replaces this is in the page.
      queueMicrotask(() => {
        if (waiting.isConnected || !parent?.isConnected) return;
        const arrived: Element[] = [];
        let next = before ? before.nextElementSibling : parent.firstElementChild;
        for (; next && next !== after; next = next.nextElementSibling) arrived.push(next);
        arrive(arrived);
      });
    };
  }, []);

  return (
    <div
      ref={box}
      data-waiting={inline ? 'section' : 'page'}
      className={`flex animate-late flex-col items-center justify-center gap-3 ${inline ? 'py-12' : 'min-h-dvh'}`}
    >
      <div
        className="h-8 w-8 animate-spin rounded-full border-[3px] border-raised border-t-ink"
        role="status"
        aria-label={label ?? 'Loading'}
      />
      {label && <p className="text-base text-muted">{label}</p>}
    </div>
  );
}

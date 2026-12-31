// src/lib/useNow.ts
import { useEffect, useState } from 'react';
import { nowMs } from './pretend';

const MINUTE = 60_000;

/**
 * The time, kept honest: it moves on with every minute, and at once when the
 * app comes back to the front. An app on the home screen is resumed rather than
 * reloaded, so without this "Free till 2:30" would still be up at three.
 */
export function useNow(): number {
  const [now, setNow] = useState(nowMs);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const wait = () => {
      timer = setTimeout(tick, MINUTE - (Date.now() % MINUTE));
    };
    const tick = () => {
      clearTimeout(timer);
      setNow(nowMs());
      wait();
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };

    wait();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  return now;
}

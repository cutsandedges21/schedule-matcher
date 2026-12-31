// src/features/coursework/WaitingCard.tsx
import { useEffect, useState } from 'react';
import { fractionAt, secondsLeft, waitWords, type Wait } from '@/domain/waiting';
import Face from '@/components/Face';
import ProgressBar from '@/components/ProgressBar';

const TICK_MS = 100;

/** What Omnivox is busy with, how far along it is and how long it still takes. */
export default function WaitingCard({ wait, finished }: { wait: Wait; finished: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, []);

  const words = finished ? 'All done' : waitWords(wait.step);
  const seconds = secondsLeft(wait, now);
  return (
    <div className="flex flex-col gap-6 py-2" aria-busy={!finished}>
      <Face mood={finished ? 'awake' : 'busy'} />
      <div>
        <p className="text-title font-medium" aria-live="polite">
          {words}
        </p>
        {/* Not read out: it changes every second. */}
        <p className="mt-1 text-base tabular-nums text-muted" aria-hidden>
          {finished ? 'Opening it now.' : seconds > 0 ? `About ${seconds} ${seconds === 1 ? 'second' : 'seconds'} left` : 'Almost there'}
        </p>
      </div>
      <ProgressBar value={finished ? 1 : fractionAt(wait, now)} label={words} />
    </div>
  );
}

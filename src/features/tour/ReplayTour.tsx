// src/features/tour/ReplayTour.tsx
import { useState } from 'react';
import { useTour } from './TourHost';

/** The row in Settings that starts the tutorial again. */
export default function ReplayTour() {
  const tour = useTour();
  const [failed, setFailed] = useState(false);
  if (!tour) return null;

  return (
    <button
      type="button"
      data-tour="replay"
      onPointerEnter={tour.preload}
      onClick={async () => setFailed(!(await tour.start({ returnTo: '/settings', fresh: false })))}
      className="flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl bg-surface px-5 py-3 text-left active:bg-raised"
    >
      <span className="flex flex-col">
        <span className="text-base">Show me around</span>
        <span role="status" className="text-sm text-muted">
          {failed ? 'That didn’t load. Check your connection and tap again.' : 'Every part of the app, explained'}
        </span>
      </span>
      <span aria-hidden className="shrink-0 text-xl leading-none text-faint">
        ›
      </span>
    </button>
  );
}

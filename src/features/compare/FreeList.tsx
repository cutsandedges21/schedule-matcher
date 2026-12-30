// src/features/compare/FreeList.tsx
import { Link } from 'react-router-dom';
import { planPath, timeLeft } from '@/domain/plan';
import { formatDuration, formatMinuteRange } from '@/domain/time';
import type { Interval } from '@/domain/types';
import type { DateKey } from '@/domain/zonedTime';

/**
 * One day's shared windows, each one a way into planning something. Finding
 * the time used to be where a compare ended, and the group chat took over.
 */
export default function FreeList({
  day,
  windows,
  usernames,
  count,
  date,
  now,
}: {
  day: number;
  windows: Interval[];
  /** The friends being compared, without the viewer. */
  usernames: string[];
  /** Everyone, with the viewer. */
  count: number;
  /** The one date these times are for; null when they hold every week. */
  date: DateKey | null;
  now: { date: DateKey; minute: number };
}) {
  if (windows.length === 0) {
    return (
      <p className="rounded-xl bg-surface px-5 py-4 text-base text-muted">
        {count === 2 ? 'No time that works for both of you.' : `No time that works for all ${count} of you.`} Try another day.
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-2">
      {windows.map((window) => {
        const label = formatMinuteRange(window.start, window.end);
        if (date && !timeLeft(window, date, now)) {
          return (
            <li key={window.start} className="flex min-h-[60px] items-center gap-3 rounded-full bg-surface px-6 text-muted">
              <span className="min-w-0 flex-1 truncate text-lg tabular-nums">{label}</span>
              <span className="shrink-0 text-base">Passed</span>
            </li>
          );
        }
        return (
          <li key={window.start} className="flex min-h-[60px] items-center gap-3 rounded-full bg-free pl-6 pr-2 text-night">
            <span className="min-w-0 flex-1 truncate text-lg font-medium tabular-nums">{label}</span>
            {/* The smallest phones have room for the time or its length, not both. */}
            <span className="hidden shrink-0 text-base min-[360px]:inline">{formatDuration(window.end - window.start)}</span>
            <Link
              to={planPath({ usernames, weekday: day, date, window })}
              aria-label={`Plan something, ${label}`}
              className="flex min-h-touch shrink-0 items-center rounded-full bg-night px-5 text-base font-semibold text-ink active:opacity-80"
            >
              Plan
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

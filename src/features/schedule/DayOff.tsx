// src/features/schedule/DayOff.tsx
//
// A day without classes, drawn as one block as long as the day. Lime because
// the calendar page and Home already say "free all day" in it.
import { WEEKDAY_NAMES } from '@/domain/constants';
import type { DayOffSpan } from '@/domain/layout';
import { formatDateKey, type DateKey } from '@/domain/zonedTime';

/** The one-day view: the whole day is its reason. */
export function DayOff({ reason, date }: { reason: string; date: DateKey }) {
  // "March 26" stays on one line.
  const day = formatDateKey(date, 'long').replace(/ (?=\d+$)/, '\u00a0');
  return (
    <div className="absolute inset-0 rounded-xl border-2 border-ground bg-free-dim p-5 text-free">
      <p className="hyphens-auto break-words text-[2rem] font-medium leading-tight tracking-[-0.02em]">{reason}</p>
      <p className="mt-2 text-lg leading-snug">No classes on {day}.</p>
    </div>
  );
}

/**
 * The week view: one block over every column it covers.
 *
 * A single column on a phone is 36 to 60px wide, where words set across break
 * into "Monda-y". Turned on its side the reason stays large at any width.
 */
export function DayOffColumns({ span, columnCount }: { span: DayOffSpan; columnCount: number }) {
  const { first, days, reason } = span;
  const from = WEEKDAY_NAMES[days[0].weekday];
  const to = WEEKDAY_NAMES[days[days.length - 1].weekday];

  return (
    <div
      className={`absolute inset-y-0 overflow-hidden rounded-lg border-2 border-ground bg-free-dim px-2 py-3 text-free lg:rounded-xl lg:px-4 ${
        days.length === 1
          ? 'flex items-center gap-2 px-0 [writing-mode:vertical-rl] lg:block lg:[writing-mode:horizontal-tb]'
          : ''
      }`}
      style={{ left: `${(first / columnCount) * 100}%`, width: `${(days.length / columnCount) * 100}%` }}
    >
      <p className={`break-words font-medium leading-tight lg:text-heading ${days.length === 2 ? 'text-base' : 'text-lg'}`}>
        {/* The day names are a row away, so read aloud this has to carry its own. */}
        <span className="sr-only">{from === to ? from : `${from} to ${to}`}: </span>
        {reason}
      </p>
      <p className="text-sm lg:mt-1 lg:text-base">No classes</p>
    </div>
  );
}

// src/features/schedule/DaySelector.tsx
import { WEEKDAY_INITIALS, WEEKDAY_LABELS, WEEKDAY_NAMES } from '@/domain/constants';
import type { SchoolWeek, WeekDay } from '@/domain/schoolWeek';
import { formatDateKey, parseDateKey } from '@/domain/zonedTime';

interface Props {
  days: number[];
  selected: number;
  onSelect: (day: number) => void;
  /** The dates behind the days. Without it a chip is only its initial. */
  week?: SchoolWeek;
}

/** "Friday, March 26, Good Friday, no classes" */
function spokenLabel({ date, exception }: WeekDay): string {
  const label = formatDateKey(date, 'long');
  if (!exception) return label;
  return exception.weekday === null
    ? `${label}, ${exception.reason}, no classes`
    : `${label}, ${WEEKDAY_NAMES[exception.weekday]}’s schedule`;
}

function look(selected: boolean, off: boolean): string {
  if (off) return selected ? 'bg-free text-night' : 'bg-free-dim text-free';
  return selected ? 'bg-ink text-night' : 'bg-surface text-muted';
}

/**
 * The day chips above the grid.
 *
 * Initials rather than "Mon"/"Tue": once a weekend column appears this row
 * carries seven chips, and at roughly 60px of min-content each ("Mon" plus
 * `px-4`) they could not fit any phone narrower than ~500px. The row scrolled
 * sideways and the last days ran off the edge of the screen.
 *
 * `min-w-0` is what actually makes them fit. A flex item defaults to
 * `min-width: auto`, which refuses to shrink below its own text no matter what
 * basis it is given — so `flex-1` alone still overflowed. With `basis-0` and
 * `min-w-0` the chips divide the row evenly and always fit, which is why this
 * no longer needs `overflow-x-auto` to rescue it.
 *
 * With dates there is a second line, and "Wed" fits because it is set smaller.
 * A day off is lime, as on the calendar page, and says "Off" where its date
 * would be, so it never rests on the colour alone.
 */
export default function DaySelector({ days, selected, onSelect, week }: Props) {
  return (
    <div data-tour="day-chips" className="sticky top-0 z-10 flex gap-2 bg-ground/90 px-4 py-3 backdrop-blur lg:hidden">
      {days.map((day) => {
        const info = week?.[day - 1];
        const off = info?.exception?.weekday === null;
        return (
          <button
            key={day}
            type="button"
            aria-pressed={day === selected}
            // "M T W T F S S" has two Ts and two Ss, so the visible initial is
            // ambiguous read aloud. Give assistive tech the full day name.
            aria-label={info ? spokenLabel(info) : WEEKDAY_LABELS[day]}
            onClick={() => onSelect(day)}
            className={`h-[52px] min-w-0 flex-1 basis-0 rounded-full text-lg font-medium transition-colors ${
              look(day === selected, off)
            }`}
          >
            {info ? (
              <>
                <span className="block text-sm leading-tight">{WEEKDAY_LABELS[day]}</span>
                <span className="block text-xs tabular-nums">{off ? 'Off' : parseDateKey(info.date).day}</span>
              </>
            ) : (
              WEEKDAY_INITIALS[day]
            )}
          </button>
        );
      })}
    </div>
  );
}

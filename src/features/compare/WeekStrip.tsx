// src/features/compare/WeekStrip.tsx
import { DAY_START_MINUTE, FREE_END_MINUTE, WEEKDAY_INITIALS, WEEKDAY_NAMES } from '@/domain/constants';
import { freePills } from '@/domain/freePills';
import type { Interval } from '@/domain/types';

/** The dark rim round the pills, the same on every side and between them. */
const RIM = 5;
/** Ten pixels an hour. Holds five windows; `freePills` joins the closest two past that. */
const TRACK = { length: 140, dot: 22, gap: RIM };
const CAPSULE = { width: TRACK.dot + 2 * RIM, height: TRACK.length + 2 * RIM };

/**
 * The week at a glance: one capsule per day, 8 AM at the top and 10 PM at the
 * bottom, and a lime pill for each time everyone is free. Tap a day to see its
 * times.
 *
 * The pills are narrow on purpose. All of them end in the same half circle as
 * the capsule, so whatever a day looks like, nothing has to be cut to fit.
 */
export default function WeekStrip({
  days,
  freeByDay,
  selected,
  onSelect,
}: {
  days: number[];
  freeByDay: Record<number, Interval[]>;
  selected: number;
  onSelect: (day: number) => void;
}) {
  const index = days.indexOf(selected);

  return (
    // Reaching into the page's padding keeps seven days at 44px each on the
    // narrowest phone. The days touch, so there is nothing to miss between them.
    <div role="group" aria-label="Day" data-tour="week-strip" className="relative isolate -mx-2.5 flex">
      {/* One marker that slides, like the pill in the navigation bar. It moves by
          `left` because a transform would park it a fraction of a pixel off the
          capsule it goes round. It lies over the capsules, so that in Full its
          thin line covers their edge and is as wide on every side. */}
      {index >= 0 && (
        <span
          aria-hidden
          className="pointer-events-none absolute top-0 z-[1] flex flex-col items-center gap-2 transition-[left] duration-200 ease-out motion-reduce:transition-none"
          style={{ width: `${100 / days.length}%`, left: `${(index * 100) / days.length}%` }}
        >
          <span className="relative" style={CAPSULE}>
            <span className="week-ring absolute -inset-[3px] rounded-full border-[3px] border-ink" />
          </span>
          <span className="h-8 w-8 rounded-full bg-ink" />
        </span>
      )}

      {days.map((day) => {
        const windows = freeByDay[day] ?? [];
        const on = day === selected;
        return (
          <button
            key={day}
            type="button"
            aria-pressed={on}
            aria-label={`${WEEKDAY_NAMES[day]}, ${freeInWords(windows)}`}
            onClick={() => onSelect(day)}
            className="relative flex min-w-0 flex-1 basis-0 flex-col items-center gap-2 rounded-2xl"
          >
            <span className="relative rounded-full bg-raised" style={CAPSULE}>
              {freePills(windows, TRACK).map(({ top, height }) => (
                <span
                  key={top}
                  className="absolute rounded-full bg-free"
                  style={{ left: RIM, width: TRACK.dot, top: RIM + top, height }}
                />
              ))}
            </span>
            <span
              className={`relative z-[2] flex h-8 w-8 items-center justify-center text-base font-medium transition-colors duration-200 motion-reduce:transition-none ${
                on ? '[color:rgb(var(--on-accent))]' : 'text-muted'
              }`}
            >
              {WEEKDAY_INITIALS[day]}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** For a screen reader, which would spell out "1 h 30". */
function freeInWords(windows: readonly Interval[]): string {
  const total = windows.reduce((sum, w) => sum + w.end - w.start, 0);
  if (total === 0) return 'no shared free time';
  if (total >= FREE_END_MINUTE - DAY_START_MINUTE) return 'free together all day';
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  const parts = [hours > 0 && `${hours} ${hours === 1 ? 'hour' : 'hours'}`, minutes > 0 && `${minutes} minutes`];
  return `${parts.filter(Boolean).join(' ')} free together`;
}

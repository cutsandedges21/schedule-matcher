// src/features/compare/WeekStrip.tsx
import { DAY_START_MINUTE, FREE_END_MINUTE, WEEKDAY_INITIALS, WEEKDAY_LABELS } from '@/domain/constants';
import { formatDuration } from '@/domain/time';
import type { Interval } from '@/domain/types';

const SPAN = FREE_END_MINUTE - DAY_START_MINUTE;

/**
 * The week at a glance: one capsule per day, 8 AM at the top and 10 PM at the
 * bottom, lime wherever everyone is free. Tap a day to see its times.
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
  return (
    <div role="group" aria-label="Day" className="flex justify-between gap-2">
      {days.map((day) => {
        const windows = freeByDay[day] ?? [];
        const total = windows.reduce((sum, w) => sum + w.end - w.start, 0);
        const on = day === selected;
        return (
          <button
            key={day}
            type="button"
            aria-pressed={on}
            aria-label={`${WEEKDAY_LABELS[day]}, ${total === 0 ? 'no shared free time' : `${formatDuration(total)} free together`}`}
            onClick={() => onSelect(day)}
            className="flex min-w-0 flex-1 flex-col items-center gap-2"
          >
            <span
              className={`relative block h-32 w-full max-w-[64px] overflow-hidden rounded-full bg-surface transition-shadow ${
                on ? 'ring-[3px] ring-ink' : ''
              }`}
            >
              {windows.map((w) => (
                <span
                  key={w.start}
                  className="absolute inset-x-0 rounded-[10px] bg-free"
                  style={{
                    top: `${((w.start - DAY_START_MINUTE) / SPAN) * 100}%`,
                    height: `calc(${((w.end - w.start) / SPAN) * 100}% - 2px)`,
                  }}
                />
              ))}
            </span>
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-full text-base font-medium ${
                on ? 'bg-ink text-night' : 'text-muted'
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

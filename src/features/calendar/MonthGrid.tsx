// src/features/calendar/MonthGrid.tsx
import { WEEKDAY_INITIALS } from '@/domain/constants';
import { addMonths, leadingBlanks, monthDays } from '@/domain/month';
import { formatDateKey, parseDateKey, type DateKey } from '@/domain/zonedTime';
import NavArrow from '@/components/NavArrow';

export interface DayMark {
  /** The plan's colour, on a day that has one. A full literal class. */
  fill?: string;
  /** Times still being voted on, and nothing settled. */
  proposed?: boolean;
  /** The college is closed or on break. */
  off?: boolean;
  /** Has classes. */
  classes?: boolean;
  /** Read out after the date: "Calc study session", "Study break". */
  spoken?: string;
}

function look(mark: DayMark | undefined): string {
  if (mark?.fill) return `${mark.fill} text-night`;
  if (mark?.proposed) return 'border-2 border-dashed border-butter text-butter';
  if (mark?.off) return 'bg-free-dim text-free';
  if (mark?.classes) return 'bg-surface text-ink';
  return 'text-faint';
}

/**
 * One month, a capsule per day: a plan fills it with its space's colour, a day
 * off is lime, a class day is grey. Tapping a day picks it, tapping it again
 * lets go.
 */
export default function MonthGrid({
  month,
  today,
  marks,
  picked,
  onPick,
}: {
  month: DateKey;
  today: DateKey;
  marks: ReadonlyMap<DateKey, DayMark>;
  picked: DateKey | null;
  onPick: (date: DateKey | null) => void;
}) {
  return (
    <div data-tour="month" className="grid grid-cols-7 gap-1.5">
      {[1, 2, 3, 4, 5, 6, 7].map((day) => (
        <span key={day} aria-hidden className="pb-1 text-center text-sm text-faint">
          {WEEKDAY_INITIALS[day]}
        </span>
      ))}
      {Array.from({ length: leadingBlanks(month) }, (_, i) => (
        <span key={`blank-${i}`} />
      ))}
      {monthDays(month).map((date) => {
        const mark = marks.get(date);
        const on = date === picked;
        return (
          <button
            key={date}
            type="button"
            aria-pressed={on}
            aria-current={date === today ? 'date' : undefined}
            aria-label={[formatDateKey(date, 'long'), mark?.spoken].filter(Boolean).join(', ')}
            onClick={() => onPick(on ? null : date)}
            className={`relative flex h-[54px] items-center justify-center rounded-full text-base font-medium tabular-nums transition-shadow ${look(mark)} ${
              on ? 'ring-[3px] ring-ink' : ''
            }`}
          >
            {parseDateKey(date).day}
            {date === today && <span aria-hidden className="absolute bottom-2 h-1.5 w-1.5 rounded-full bg-current" />}
          </button>
        );
      })}
    </div>
  );
}

/** ‹ › beside the month's name. */
export function MonthArrows({ month, onChange }: { month: DateKey; onChange: (month: DateKey) => void }) {
  return (
    <div className="flex shrink-0 gap-2">
      <NavArrow label="Previous month" icon="chevron-left" onClick={() => onChange(addMonths(month, -1))} />
      <NavArrow label="Next month" icon="chevron-right" onClick={() => onChange(addMonths(month, 1))} />
    </div>
  );
}

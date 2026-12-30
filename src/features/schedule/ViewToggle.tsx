// src/features/schedule/ViewToggle.tsx
import type { ScheduleView } from './useScheduleView';

const OPTIONS: Array<{ value: ScheduleView; label: string }> = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
];

interface Props {
  value: ScheduleView;
  onChange: (next: ScheduleView) => void;
}

/**
 * The Day/Week switch above the grid.
 *
 * Two visible segments rather than one button that flips, because a lone button
 * reading "Week" is genuinely ambiguous — it says both "you are looking at the
 * week" and "tap here for the week" — and there is no room beside the grid for
 * a label long enough to disambiguate it.
 *
 * `aria-pressed` rather than a radiogroup: these are the same toggle buttons the
 * day chips use, and matching them keeps one interaction pattern in this header
 * instead of two.
 */
export default function ViewToggle({ value, onChange }: Props) {
  return (
    <div
      role="group"
      aria-label="Schedule view"
      className="flex rounded-full bg-surface p-1"
    >
      {OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={`min-h-touch flex-1 rounded-full px-5 text-sm font-semibold transition-colors ${
            value === option.value ? 'bg-ink text-night' : 'text-muted'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

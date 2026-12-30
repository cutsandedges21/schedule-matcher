// src/components/DateChip.tsx
import { formatDateKey, parseDateKey, type DateKey } from '@/domain/zonedTime';

/** A date as a small capsule, "Thu" over "4", for the start of a list row. */
export default function DateChip({ date }: { date: DateKey }) {
  return (
    <span className="flex h-14 w-11 shrink-0 flex-col items-center justify-center rounded-full bg-raised leading-none">
      <span className="text-[11px] text-muted">{formatDateKey(date, 'weekday')}</span>
      <span className="mt-1 text-lg font-medium leading-none tabular-nums">{parseDateKey(date).day}</span>
    </span>
  );
}

// src/features/availability/AvailabilityHeatmap.tsx
import { useState } from 'react';
import type { GridCell, GridDay } from '@/domain/availability';
import { formatDateKey, formatTimeIn, parseDateKey, type DateKey } from '@/domain/zonedTime';
import { formatHourLabel } from '@/domain/time';
import NavArrow from '@/components/NavArrow';

const DAYS_PER_PAGE = 7;

/**
 * Literal classes per bucket, never interpolated (the JIT scanner rule in
 * domain/color.ts). One hue from dark to bright, so the order survives any kind
 * of colour blindness, and every cell has a spoken label.
 */
function cellClass(cell: GridCell, total: number, past: boolean): string {
  if (past) return 'bg-transparent';
  const ratio = total === 0 ? 0 : cell.available.length / total;
  if (ratio === 1) return 'bg-free text-night';
  if (ratio >= 0.75) return 'bg-free/60';
  if (ratio >= 0.5) return 'bg-free/35';
  if (ratio > 0) return 'bg-free/15';
  return 'bg-raised';
}

export default function AvailabilityHeatmap({
  grid,
  countedTotal,
  labelOf,
  timeZone,
  nowMs,
}: {
  grid: readonly GridDay[];
  countedTotal: number;
  labelOf: (id: string) => string;
  timeZone: string;
  nowMs: number;
}) {
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<{ date: DateKey; cell: GridCell } | null>(null);
  const pages = Math.max(1, Math.ceil(grid.length / DAYS_PER_PAGE));
  const days = grid.slice(page * DAYS_PER_PAGE, (page + 1) * DAYS_PER_PAGE);
  const rows = days[0]?.cells.length ?? 0;

  if (rows === 0) return null;

  return (
    <div className="flex flex-col gap-3">
      {pages > 1 && (
        <div className="flex items-center justify-between">
          <span className="text-base text-muted">
            Days {page * DAYS_PER_PAGE + 1}–{Math.min(grid.length, (page + 1) * DAYS_PER_PAGE)} of {grid.length}
          </span>
          <div className="flex gap-2">
            <NavArrow label="Earlier days" icon="chevron-left" disabled={page === 0} onClick={() => setPage(page - 1)} />
            <NavArrow label="Later days" icon="chevron-right" disabled={page >= pages - 1} onClick={() => setPage(page + 1)} />
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full table-fixed border-separate border-spacing-1 text-[11px]">
          <thead>
            <tr>
              <th className="w-9" />
              {days.map((day) => (
                <th key={day.date} scope="col" className="pb-1 text-sm font-medium text-muted">
                  <span className="block">{formatDateKey(day.date, 'weekday')}</span>
                  <span className="block text-xs text-faint">{parseDateKey(day.date).day}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rows }, (_, row) => {
              const minute = days[0].cells[row].startMinute;
              return (
                <tr key={minute}>
                  <th scope="row" className="text-left align-top text-[11px] font-normal leading-none text-faint">
                    {minute % 60 === 0 ? formatHourLabel(minute) : ''}
                  </th>
                  {days.map((day) => {
                    const cell = day.cells[row];
                    if (!cell) return <td key={day.date} />;
                    const past = cell.start < nowMs;
                    const isSelected = selected?.cell.start === cell.start;
                    return (
                      <td key={day.date} className="p-0">
                        <button
                          type="button"
                          onClick={() => setSelected(isSelected ? null : { date: day.date, cell })}
                          aria-label={`${formatDateKey(day.date)}, ${formatTimeIn(cell.start, timeZone)}: ${
                            past ? 'already passed' : `${cell.available.length} of ${countedTotal} free`
                          }`}
                          className={`block h-5 w-full rounded-md ${cellClass(cell, countedTotal, past)} ${
                            isSelected ? 'ring-[3px] ring-ink' : ''
                          }`}
                        />
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {selected ? (
        <div className="rounded-xl bg-raised px-5 py-4 text-base" aria-live="polite">
          <p className="font-medium">
            {formatDateKey(selected.date)}, {formatTimeIn(selected.cell.start, timeZone)}
          </p>
          <p className="text-free">
            Free: {selected.cell.available.length ? selected.cell.available.map(labelOf).join(', ') : 'nobody'}
          </p>
          <p className="text-muted">
            Busy: {selected.cell.busy.length ? selected.cell.busy.map(labelOf).join(', ') : 'nobody'}
          </p>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
          <span className="flex items-center gap-1.5"><span className="inline-block h-3.5 w-3.5 rounded bg-free" /> Everyone</span>
          <span className="flex items-center gap-1.5"><span className="inline-block h-3.5 w-3.5 rounded bg-free/35" /> Some</span>
          <span className="flex items-center gap-1.5"><span className="inline-block h-3.5 w-3.5 rounded bg-raised" /> Nobody</span>
          <span>Tap a square for names.</span>
        </div>
      )}
    </div>
  );
}

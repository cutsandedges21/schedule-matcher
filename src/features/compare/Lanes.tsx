// src/features/compare/Lanes.tsx
import { useState } from 'react';
import { FREE_END_MINUTE } from '@/domain/constants';
import { axisHours, computeAxis, computeLayout } from '@/domain/layout';
import { formatHourLabel, formatMinuteRange } from '@/domain/time';
import { CLASS_COLORS } from '@/domain/color';
import type { ClassMeeting, Interval } from '@/domain/types';
import Avatar from '@/components/Avatar';
import type { ComparePerson } from './people';

/** Shorter than the schedule's own hours: this has to show a whole day, 8 to 10, without much scrolling. */
const HOUR_PX = 38;
/** Below this a free bar has no room for its times. */
const LABEL_MINUTES = 45;

/**
 * Everybody's day as a capsule, side by side, with a bar across all of them
 * wherever nobody has class. The bar is a shade back from the solid lime of the
 * list above it, which is the answer; this is the working. A class two people share is the same colour
 * at the same height in both, because colours come from the class name.
 */
export default function Lanes({ people, day, windows }: { people: ComparePerson[]; day: number; windows: Interval[] }) {
  const [picked, setPicked] = useState<{ person: string; meeting: ClassMeeting } | null>(null);

  const axis = computeAxis(people.flatMap((p) => p.classes), FREE_END_MINUTE);
  const span = axis.endMinute - axis.startMinute;
  const height = (span / 60) * HOUR_PX;
  const top = (minute: number) => ((minute - axis.startMinute) / 60) * HOUR_PX;
  const roomy = people.length <= 3;
  const open = picked && picked.meeting.days.includes(day) ? picked : null;

  return (
    <div>
      <div className="flex">
        <div className="w-11 shrink-0" />
        <ul className="flex min-w-0 flex-1 gap-1.5">
          {people.map((person) => (
            <li key={person.id} className="flex min-w-0 flex-1 basis-0 flex-col items-center gap-1.5 pb-3">
              <Avatar username={person.username} />
              <span className="w-full truncate text-center text-sm text-muted">{person.name}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex">
        <div aria-hidden className="relative w-11 shrink-0" style={{ height }}>
          {axisHours(axis)
            .filter((_, i) => i % 2 === 0)
            .map((minute) => (
              <span
                key={minute}
                className="absolute left-0 -translate-y-1/2 text-xs tabular-nums text-faint"
                style={{ top: Math.min(height - 6, Math.max(6, top(minute))) }}
              >
                {formatHourLabel(minute)}
              </span>
            ))}
        </div>

        <div className="relative flex min-w-0 flex-1 gap-1.5" style={{ height }}>
          {people.map((person) => (
            // The corner of a class block, whose border is the lane's own colour, so
            // a class at the very start or end of the day fits it instead of being cut.
            <div key={person.id} className="relative min-w-0 flex-1 basis-0 overflow-hidden rounded-[14px] bg-surface">
              {computeLayout(person.classes, [day], axis).map((block) => {
                const palette = CLASS_COLORS[block.meeting.color] ?? CLASS_COLORS.indigo;
                const width = 100 / block.laneCount;
                const on = open?.meeting.id === block.meeting.id;
                return (
                  <button
                    key={block.meeting.id}
                    type="button"
                    aria-pressed={on}
                    aria-label={`${person.name}: ${block.meeting.name}, ${formatMinuteRange(block.meeting.startMinute, block.meeting.endMinute)}`}
                    onClick={() => setPicked(on ? null : { person: person.name, meeting: block.meeting })}
                    className={`absolute flex overflow-hidden rounded-[14px] border-2 border-surface px-2 py-1 text-left ${palette.block} ${palette.text}`}
                    style={{
                      top: `${block.topPct}%`,
                      height: `${block.heightPct}%`,
                      left: `${block.lane * width}%`,
                      width: `${width}%`,
                    }}
                  >
                    <span className={`min-w-0 truncate font-medium leading-tight ${roomy ? 'text-[13px]' : 'text-[11px]'}`}>
                      {block.meeting.name}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}

          {/* Taps fall through: the same times are buttons in the list above. Two
              pixels in on every side, like the classes, so both ends of the day
              show the lanes' own even edge. */}
          {windows.map((w) => (
            <div
              key={w.start}
              aria-hidden
              className="pointer-events-none absolute inset-x-[2px] flex justify-center rounded-[12px] bg-free-dim text-free"
              style={{ top: top(w.start) + 2, height: ((w.end - w.start) / 60) * HOUR_PX - 4 }}
            >
              {w.end - w.start >= LABEL_MINUTES && (
                <span className="truncate px-3 pt-1 text-sm font-medium tabular-nums">{formatMinuteRange(w.start, w.end)}</span>
              )}
            </div>
          ))}
        </div>
      </div>

      <p aria-live="polite" className="mt-3 pl-11 text-sm text-muted">
        {open
          ? [
              `${open.person}: ${open.meeting.name}`,
              formatMinuteRange(open.meeting.startMinute, open.meeting.endMinute),
              open.meeting.room,
            ]
              .filter(Boolean)
              .join(', ')
          : people.some((person) => person.classes.some((c) => c.days.includes(day)))
            ? 'Tap a class for its time and room.'
            : ''}
      </p>
    </div>
  );
}

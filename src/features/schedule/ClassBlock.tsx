// src/features/schedule/ClassBlock.tsx
import type { CSSProperties } from 'react';
import { CLASS_COLORS } from '@/domain/color';
import { formatMinuteRange, formatMinutesCompact } from '@/domain/time';
import { WEEKDAY_LABELS } from '@/domain/constants';
import { HOUR_HEIGHT_PX } from '@/components/HourGrid';
import type { PositionedBlock } from '@/domain/layout';

// Approximate rendered line heights, used only to decide whether the *optional*
// third line fits: name and time always render, and a 50-minute class (~53px)
// has room for exactly those two.
const NAME_LINE_PX = 23;
const DETAIL_LINE_PX = 17;
const BLOCK_CHROME_PX = 20; // py-2 padding and the gap between blocks
const WEEK_LINE_PX = 13;
const WEEK_CHROME_PX = 30; // the same for a phone's week, and the start time

interface Props {
  block: PositionedBlock;
  /** Edit mode only. When given, the block becomes a real button. */
  onSelect?: () => void;
  /**
   * Which grid this block is sitting in.
   *
   * 'week' is the every-day-at-once layout, where a column is around 55px wide
   * on a phone. Below `lg` that variant shrinks its type and drops room and
   * instructor entirely: at that width they truncate to two or three characters,
   * which is noise rather than detail.
   */
  variant?: 'day' | 'week';
  /**
   * What tapping does. 'edit' opens the editor; 'view' opens the read-only
   * details card (room, instructor, days) on a schedule that isn't being edited.
   */
  mode?: 'edit' | 'view';
  /** View mode only: this block's class is the one in the details card. */
  selected?: boolean;
}

export default function ClassBlock({
  block, onSelect, variant = 'day', mode = 'edit', selected = false,
}: Props) {
  const styles = CLASS_COLORS[block.meeting.color] ?? CLASS_COLORS.indigo;
  const week = variant === 'week';
  const widthPct = 100 / block.laneCount;

  // Block height in px depends only on the meeting's own duration (see
  // domain/layout.ts: heightPct * gridHeight cancels the axis span out to
  // duration/60 * HOUR_HEIGHT_PX), so it can be computed directly here
  // without threading the axis through as a prop.
  const durationMinutes = block.meeting.endMinute - block.meeting.startMinute;
  const heightPx = (durationMinutes / 60) * HOUR_HEIGHT_PX;
  const showInstructor =
    !!block.meeting.instructor && heightPx >= BLOCK_CHROME_PX + NAME_LINE_PX + 2 * DETAIL_LINE_PX;

  // A long name gets a second line when nothing else has to go for it.
  const twoLines = heightPx >= BLOCK_CHROME_PX + 2 * NAME_LINE_PX + (showInstructor ? 2 : 1) * DETAIL_LINE_PX;

  // In a phone's week a line holds one word, so the name takes the lines there are, above the start time.
  const weekLines = Math.min(6, Math.max(2, Math.floor((heightPx - WEEK_CHROME_PX) / WEEK_LINE_PX)));

  const positioning = {
    top: `${block.topPct}%`,
    height: `${block.heightPct}%`,
    left: `${block.lane * widthPct}%`,
    width: `${widthPct}%`,
  };

  // One constant, so the div and button branches cannot drift apart. The ground
  // border is the gap between two classes that touch.
  const className = `absolute flex flex-col items-start justify-start overflow-hidden border-2 border-ground text-left ${
    week ? 'rounded-lg px-1.5 py-1.5 lg:rounded-xl lg:px-3 lg:py-2' : 'rounded-xl px-4 py-2'
  } ${styles.block} ${styles.text} ${selected ? 'ring-[3px] ring-inset ring-ink' : ''}`;

  const { startMinute, endMinute, room, instructor, name } = block.meeting;
  const detailClass = `w-full truncate leading-tight ${week ? 'hidden text-[13px] lg:block' : 'text-sm'}`;

  const content = (
    <>
      {/* On a phone's week a column is about 55px, so the name wraps instead of
          being cut to "Calc…", and the start time is all that fits under it. */}
      <p
        className={`w-full font-semibold ${
          week ? 'line-clamp-2 [-webkit-line-clamp:var(--lines)] hyphens-auto break-words text-[11px] leading-[1.15] lg:truncate lg:text-base lg:leading-tight' : `${twoLines ? 'line-clamp-2' : 'truncate'} text-lg leading-tight`
        }`}
        style={week ? ({ '--lines': weekLines } as CSSProperties) : undefined}
      >
        {name}
      </p>
      {week && <p className="text-[11px] tabular-nums leading-tight lg:hidden">{formatMinutesCompact(startMinute)}</p>}
      <p className={detailClass}>
        {formatMinuteRange(startMinute, endMinute)}
        {room ? `, ${room}` : ''}
      </p>
      {showInstructor && <p className={detailClass}>{instructor}</p>}
    </>
  );

  // `data-class-block` marks a block whether or not it is interactive. It is
  // read by ScheduleGrid's long-press handler to tell "pressed a class" from
  // "pressed empty space" — a distinction that does not depend on whether this
  // particular block happens to be tappable.
  if (!onSelect) {
    return <div data-class-block="" className={className} style={positioning}>{content}</div>;
  }

  // A class meeting twice a week puts two identical blocks on screen at once in
  // the week grid, so the day is what tells them apart. The day grid shows one
  // day at a time and has nothing to disambiguate against.
  const where = week ? `${block.meeting.name}, ${WEEKDAY_LABELS[block.day]}` : block.meeting.name;

  return (
    <button
      type="button"
      data-class-block=""
      onClick={onSelect}
      aria-label={mode === 'view' ? `Details for ${where}` : `Edit ${where}`}
      aria-pressed={mode === 'view' ? selected : undefined}
      className={className}
      style={positioning}
    >
      {content}
    </button>
  );
}

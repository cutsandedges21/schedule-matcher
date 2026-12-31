// src/features/coursework/CourseworkLine.tsx
import { CLASS_COLORS } from '@/domain/color';
import { dueDate, dueLabel, isDueSoon, type CourseworkClass, type CourseworkItem } from '@/domain/coursework';
import { formatTimeIn } from '@/domain/zonedTime';
import DateChip from '@/components/DateChip';
import { Badge } from '@/components/Layout';
import TwoLines from '@/components/TwoLines';

/** What is inside a row, on Home and on the full page. The caller decides what tapping it does. */
export default function CourseworkLine({
  item,
  course,
  now,
  zone,
  withTime = false,
  open = false,
}: {
  item: CourseworkItem;
  course: CourseworkClass;
  now: number;
  zone: string;
  /** Adds the hour, for something that has one. */
  withTime?: boolean;
  /** Every word of it, on as many lines as that takes. */
  open?: boolean;
}) {
  const color = course.color && (CLASS_COLORS[course.color] ?? CLASS_COLORS.indigo);
  const done = item.doneAt !== null;
  const date = dueDate(item, zone);
  const title = <span className={done ? 'line-through' : undefined}>{item.title}</span>;
  const detail = (
    <>
      {color && <span aria-hidden className={`mr-1.5 inline-block h-2 w-2 rounded-full ${color.block}`} />}
      {withTime && !item.allDay ? `${formatTimeIn(item.dueAt, zone)} · ${course.name}` : course.name}
    </>
  );
  const badge = <Badge tone={!done && isDueSoon(item, now, zone) ? 'yellow' : 'grey'}>{done ? 'Done' : dueLabel(item, now, zone)}</Badge>;

  if (open) {
    return (
      <>
        <DateChip date={date} />
        <span className="min-w-0 flex-1 pt-1 [overflow-wrap:anywhere]">
          <span className="block text-base font-medium leading-snug">{title}</span>
          <span className="mt-1 block text-sm text-muted">{detail}</span>
          <span className="mt-2 flex">{badge}</span>
        </span>
      </>
    );
  }
  return (
    <>
      <DateChip date={date} />
      <TwoLines title={title} detail={detail} />
      {badge}
    </>
  );
}

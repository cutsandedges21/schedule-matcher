// src/features/coursework/CourseworkRow.tsx
import { useId, useState } from 'react';
import type { CourseworkClass, CourseworkItem } from '@/domain/coursework';
import Button from '@/components/Button';
import CourseworkLine from './CourseworkLine';

/**
 * One line on the full page. Omnivox names are long and a phone is narrow, so a
 * tap opens it to the whole name and the class.
 */
export default function CourseworkRow({
  item,
  course,
  now,
  zone,
  onTick,
}: {
  item: CourseworkItem;
  course: CourseworkClass;
  now: number;
  zone: string;
  /** Left out for what is only to read: it is over, or there is nothing to finish. */
  onTick?: (item: CourseworkItem, doneAt: number | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const actions = useId();
  return (
    <li className="rounded-xl bg-surface">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open && onTick ? actions : undefined}
        onClick={() => setOpen(!open)}
        className={`flex min-h-[64px] w-full gap-3 rounded-xl px-4 py-3 text-left active:bg-raised ${open ? 'items-start' : 'items-center'}`}
      >
        <CourseworkLine item={item} course={course} now={now} zone={zone} withTime open={open} />
      </button>
      {open && onTick && (
        // In line with the words above: past the date and the gap.
        <div id={actions} className="pb-4 pl-[72px] pr-4">
          <Button size="sm" variant="secondary" onClick={() => onTick(item, item.doneAt === null ? Date.now() : null)}>
            {item.doneAt === null ? 'Mark as done' : 'Not done yet'}
          </Button>
        </div>
      )}
    </li>
  );
}

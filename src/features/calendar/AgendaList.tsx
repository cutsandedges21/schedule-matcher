// src/features/calendar/AgendaList.tsx
import { Link } from 'react-router-dom';
import { epochToZoned, formatSpanIn, type DateKey } from '@/domain/zonedTime';
import DateChip from '@/components/DateChip';
import { Badge, InlineEmpty, rowClassName, type BadgeTone } from '@/components/Layout';
import TwoLines from '@/components/TwoLines';

export type AgendaTone = 'event' | 'cancelled' | 'proposed' | 'class';

export interface AgendaItem {
  key: string;
  start: number;
  end: number;
  title: string;
  detail?: string | null;
  /** The last day, of something that runs for more than one. */
  through?: DateKey;
  /** The days it colours on the month, when that is not just the day it starts. */
  marked?: readonly DateKey[];
  /** Said instead of the hours, for something with no start and end: "Due 11:59 PM". Empty says nothing. */
  when?: string;
  href?: string;
  tone: AgendaTone;
  /** The space's or class's colour, as a full literal background class. */
  color: string;
  badge?: { text: string; tone: BadgeTone };
  /** What the tutorial finds the row by. */
  tour?: string;
}

/**
 * Plans in time order. Confirmed, cancelled and merely proposed times must
 * never look alike — a student who sees a poll option styled as an event will
 * turn up to it. So each differs in more than colour: proposed times are dashed
 * and labelled, cancelled ones are struck through and labelled.
 *
 * `dated` puts the date in front of each row, for a list that spans days.
 */
export default function AgendaList({
  items,
  timeZone,
  dated,
  emptyText,
}: {
  items: readonly AgendaItem[];
  timeZone: string;
  dated: boolean;
  emptyText: string;
}) {
  if (items.length === 0) return <InlineEmpty>{emptyText}</InlineEmpty>;

  return (
    <ol className="flex flex-col gap-2">
      {[...items]
        .sort((a, b) => a.start - b.start || a.end - b.end)
        .map((item) => {
          const cancelled = item.tone === 'cancelled';
          const className = `${rowClassName} ${item.tone === 'proposed' ? 'border-2 border-dashed border-butter bg-ground' : ''} ${
            item.href ? '' : 'active:bg-surface'
          }`;
          const body = (
            <>
              {dated ? (
                <DateChip date={epochToZoned(item.start, timeZone).date} />
              ) : (
                <span aria-hidden className={`h-10 w-2 shrink-0 rounded-full ${cancelled ? 'bg-high' : item.color}`} />
              )}
              <TwoLines
                // A row that opens has the rest inside. One that does not has to say it all.
                whole={!item.href}
                title={<span className={cancelled ? 'text-muted line-through' : ''}>{item.title}</span>}
                detail={[item.when ?? formatSpanIn(item.start, item.end, timeZone), item.detail].filter(Boolean).join(', ')}
              />
              {item.tone === 'proposed' && <Badge tone="yellow">Voting</Badge>}
              {cancelled && <Badge tone="red">Cancelled</Badge>}
              {item.badge && !cancelled && <Badge tone={item.badge.tone}>{item.badge.text}</Badge>}
            </>
          );
          return (
            <li key={item.key} data-tour={item.tour}>
              {item.href ? (
                <Link to={item.href} className={className}>
                  {body}
                </Link>
              ) : (
                <div className={className}>{body}</div>
              )}
            </li>
          );
        })}
    </ol>
  );
}

// src/features/calendar/agenda.ts
import { occurrencesInRange, responseOf, type SpaceEvent } from '@/domain/events';
import { pollIsOpen, type Poll } from '@/domain/polls';
import { epochToZoned, type DateKey } from '@/domain/zonedTime';
import { spaceColor } from '@/features/spaces/spaceColor';
import type { AgendaItem } from './AgendaList';
import type { DayMark } from './MonthGrid';

const RESPONSE_BADGES = {
  going: { text: 'Going', tone: 'green' },
  maybe: { text: 'Maybe', tone: 'yellow' },
  declined: { text: 'Not going', tone: 'grey' },
  pending: { text: 'Reply', tone: 'blue' },
} as const;

export function eventItems(
  events: readonly SpaceEvent[],
  from: number,
  to: number,
  viewerId: string,
  options: { showSpace?: boolean } = {}
): AgendaItem[] {
  return occurrencesInRange(events, from, to).map(({ event, start, end }) => {
    const response = responseOf(event, viewerId);
    const detail = [options.showSpace ? event.spaceName : null, event.location].filter(Boolean).join(', ');
    return {
      key: `${event.id}-${start}`,
      start,
      end,
      title: event.title,
      detail: detail || null,
      href: `/spaces/${event.spaceId}/events/${event.id}`,
      tone: event.status === 'cancelled' ? 'cancelled' : 'event',
      color: spaceColor(event.spaceId).block,
      badge: response ? RESPONSE_BADGES[response] : undefined,
    };
  });
}

/** Open scheduling polls' times, shown as proposals — never as events. */
export function proposedItems(polls: readonly Poll[], from: number, to: number, nowMs: number): AgendaItem[] {
  return polls
    .filter((poll) => poll.kind === 'schedule' && pollIsOpen(poll, nowMs) && !poll.eventId)
    .flatMap((poll) =>
      poll.options
        .filter((o) => o.startsAt !== null && o.endsAt !== null && o.startsAt < to && o.endsAt > from)
        .map((o) => ({
          key: `${poll.id}-${o.id}`,
          start: o.startsAt as number,
          end: o.endsAt as number,
          title: poll.question,
          detail: null,
          href: `/spaces/${poll.spaceId}/polls/${poll.id}`,
          tone: 'proposed' as const,
          color: 'bg-butter',
        }))
    );
}

/**
 * What each day of a month grid shows. A settled plan wins over a proposed
 * time, and either wins over what the college calendar says.
 */
export function planMarks(items: readonly AgendaItem[], timeZone: string): Map<DateKey, DayMark> {
  const marks = new Map<DateKey, DayMark>();
  for (const item of [...items].sort((a, b) => a.start - b.start)) {
    if (item.tone === 'cancelled') continue;
    const date = epochToZoned(item.start, timeZone).date;
    const mark = marks.get(date) ?? {};
    if (item.tone === 'proposed') mark.proposed = true;
    else mark.fill ??= item.color;
    mark.spoken = mark.spoken ? `${mark.spoken}, ${item.title}` : item.title;
    marks.set(date, mark);
  }
  return marks;
}

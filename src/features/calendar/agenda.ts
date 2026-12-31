// src/features/calendar/agenda.ts
import { CLASS_COLORS } from '@/domain/color';
import { classOf, dueDate, isToDo, type CourseworkItem } from '@/domain/coursework';
import { occurrencesInRange, responseOf, type SpaceEvent } from '@/domain/events';
import { pollIsOpen, type Poll } from '@/domain/polls';
import type { ClassMeeting } from '@/domain/types';
import { addDays, epochToZoned, formatTimeIn, zonedToEpoch, type DateKey } from '@/domain/zonedTime';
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

/**
 * Tests, due dates and what the college's own calendar adds, from Omnivox.
 * Clubs stay on their own page: this is what a student has to be ready for.
 */
export function dueItems(items: readonly CourseworkItem[], classes: readonly ClassMeeting[], from: number, to: number, zone: string): AgendaItem[] {
  return items
    .filter((i) => i.kind !== 'event')
    .map((item) => {
      const course = classOf(item, classes);
      const day = dueDate(item, zone);
      return {
        key: `due-${item.id}`,
        // A whole day is stored as midnight in Montreal. Here it is that day on the student's own clock.
        start: item.allDay ? zonedToEpoch(day, 0, zone) : item.dueAt,
        end: item.allDay ? zonedToEpoch(addDays(day, 1), 0, zone) : item.dueAt,
        title: item.title,
        when: item.allDay ? 'All day' : `${item.kind === 'assignment' ? 'Due ' : ''}${formatTimeIn(item.dueAt, zone)}`,
        detail: course.name,
        href: '/coursework',
        tone: 'event' as const,
        color: (CLASS_COLORS[course.color ?? ''] ?? CLASS_COLORS.orange).block,
        badge: item.doneAt !== null ? { text: 'Done', tone: 'grey' as const } : isToDo(item) ? { text: item.kind === 'test' ? 'Test' : 'Due', tone: 'yellow' as const } : undefined,
      };
    })
    .filter((i) => i.start >= from && i.start < to);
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

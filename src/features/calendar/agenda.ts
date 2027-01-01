// src/features/calendar/agenda.ts
import { CLASS_COLORS } from '@/domain/color';
import { classOf, dueDate, isToDo, type CourseworkItem } from '@/domain/coursework';
import { eventPath, occurrencesInRange, responseOf, type SpaceEvent } from '@/domain/events';
import { pollIsOpen, type Poll } from '@/domain/polls';
import type { CollegeDate } from '@/domain/schoolCalendar';
import type { ClassMeeting } from '@/domain/types';
import { addDays, eachDateKey, epochToZoned, formatDateKey, formatTimeIn, zonedToEpoch, type DateKey } from '@/domain/zonedTime';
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
      href: eventPath(event),
      tone: event.status === 'cancelled' ? 'cancelled' : 'event',
      color: spaceColor(event.spaceId ?? event.id).block,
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

/** Deadlines, exams and the rest of what the college publishes. */
export function collegeItems(dates: readonly CollegeDate[], college: string, zone: string): AgendaItem[] {
  return dates.map((d) => ({
    key: `college-${d.firstDay}-${d.title}`,
    start: zonedToEpoch(d.firstDay, 0, zone),
    end: zonedToEpoch(addDays(d.lastDay, 1), 0, zone),
    through: d.lastDay,
    // Two weeks of registration would paint over the month. The day it ends is the one that counts.
    marked: d.exams ? eachDateKey(d.firstDay, d.lastDay) : [d.lastDay],
    title: d.title,
    when: d.firstDay === d.lastDay ? '' : `Until ${formatDateKey(d.lastDay)}`,
    detail: d.note ?? college,
    tone: 'event',
    // Red for exams, which no class and no space can be.
    color: d.exams ? 'bg-coral' : CLASS_COLORS.orange.block,
    tour: 'college-date',
  }));
}

/**
 * Omnivox has the college's calendar too, in its own words. A day the app has a
 * date of its own for is not said a second time.
 */
export function notSaidTwice(items: readonly CourseworkItem[], dates: readonly CollegeDate[], zone: string): CourseworkItem[] {
  const said = new Set(dates.flatMap((d) => [d.firstDay, d.lastDay]));
  return items.filter((i) => i.kind !== 'calendar' || !said.has(dueDate(i, zone)));
}

/** Whether something is on that day: the day it starts, or any day up to its last. */
export function isOn(item: AgendaItem, date: DateKey, zone: string): boolean {
  const first = epochToZoned(item.start, zone).date;
  return first <= date && date <= (item.through ?? first);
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
    for (const date of item.marked ?? [epochToZoned(item.start, timeZone).date]) {
      const mark = marks.get(date) ?? {};
      if (item.tone === 'proposed') mark.proposed = true;
      else mark.fill ??= item.color;
      mark.spoken = mark.spoken ? `${mark.spoken}, ${item.title}` : item.title;
      marks.set(date, mark);
    }
  }
  return marks;
}

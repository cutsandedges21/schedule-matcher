// src/features/calendar/CalendarPage.tsx
import { useState } from 'react';
import { useAuth } from '@/features/auth/AuthProvider';
import { useCoursework } from '@/features/coursework/api';
import { useSchedule } from '@/features/schedule/useSchedule';
import { runOn } from '@/domain/classTerms';
import { useMyTerms } from '@/features/school/useMyTerms';
import { listCollegeDates, listMyClassDays } from '@/features/school/api';
import { useAsyncData } from '@/lib/useAsyncData';
import { useNow } from '@/lib/useNow';
import { CLASS_COLORS } from '@/domain/color';
import { shown } from '@/domain/coursework';
import { schoolById } from '@/domain/schools';
import { classItems } from '@/domain/today';
import { addMonths, monthDays, monthLabel, monthOf } from '@/domain/month';
import { TIME_ZONE, formatDateKey, isoWeekday, todayIn, zonedToEpoch } from '@/domain/zonedTime';
import { Notice, PageHeader, Section } from '@/components/Layout';
import Spinner from '@/components/Spinner';
import { listMyEvents } from '@/features/events/api';
import AgendaList, { type AgendaItem } from './AgendaList';
import { collegeItems, dueItems, eventItems, isOn, notSaidTwice, planMarks } from './agenda';
import MonthGrid, { MonthArrows } from './MonthGrid';

/**
 * Every plan in every space the student is in, their college's deadlines and exams, and everything due from
 * Omnivox, over the days they have class and the days they do not. The list under the month is
 * what is coming; tapping a day narrows it to that day, classes included.
 */
export default function CalendarPage() {
  const { session, profile } = useAuth();
  const userId = session?.user.id ?? '';
  const zone = TIME_ZONE;
  const now = useNow();
  const today = todayIn(zone, now);
  const [month, setMonth] = useState(() => monthOf(today));
  const [picked, setPicked] = useState<string | null>(null);

  const days = monthDays(month);
  const from = zonedToEpoch(month, 0, zone);
  const to = zonedToEpoch(addMonths(month, 1), 0, zone);
  const events = useAsyncData(
    () => listMyEvents(new Date(from).toISOString(), new Date(to).toISOString()),
    [month],
    'Could not load your calendar.',
    `events:mine:${month}`
  );
  const schedule = useSchedule(userId);
  const { terms, loading: termsLoading } = useMyTerms();
  // Absent for a student without Omnivox here, and on failure.
  const coursework = useCoursework().data;
  // Quietly absent on failure: every weekday then reads as an ordinary one.
  const classDays = useAsyncData(
    () => listMyClassDays(days[0], days[days.length - 1]),
    [month],
    '',
    `calendar:${profile?.school}:${month}`
  );
  const exceptions = new Map((classDays.data ?? []).map((d) => [d.date, d]));

  const school = profile?.school ?? null;
  const published = useAsyncData(
    () => listCollegeDates(school, days[0], days[days.length - 1]),
    [school, month],
    'Could not load your college’s dates.',
    `calendar:dates:${school}:${month}`
  );
  const hidden = coursework?.sync.hidden ?? [];
  // Somebody who switched their college's calendar off in Omnivox does not want it from here either.
  const collegeDates = hidden.includes('calendar') ? [] : (published.data ?? []);

  const plans = [
    ...eventItems(events.data ?? [], from, to, userId, { showSpace: true }),
    ...collegeItems(collegeDates, schoolById(school).name, zone),
    ...dueItems(notSaidTwice(shown(coursework?.items ?? [], hidden), collegeDates, zone), schedule.classes, from, to, zone),
  ];
  const ran = (date: string) =>
    !termsLoading && runOn(date, schedule.classes, terms, today)
      ? classItems(schedule.classes, isoWeekday(date), exceptions.get(date) ?? null)
      : [];
  const marks = planMarks(plans, zone);
  for (const date of days) {
    const mark = marks.get(date) ?? {};
    const exception = exceptions.get(date) ?? null;
    // A Saturday in the middle of a term is not a day off, it is a Saturday.
    if (exception?.weekday === null && isoWeekday(date) <= 5) {
      mark.off = true;
      mark.spoken ??= exception.reason;
    } else if (ran(date).length > 0) {
      mark.classes = true;
      mark.spoken ??= 'classes';
    }
    marks.set(date, mark);
  }

  const classesOn = (date: string): AgendaItem[] =>
    ran(date).map((c) => ({
      key: c.key,
      start: zonedToEpoch(date, c.startMinute, zone),
      end: zonedToEpoch(date, c.endMinute, zone),
      title: c.title,
      detail: c.where,
      tone: 'class',
      color: (CLASS_COLORS[c.color ?? ''] ?? CLASS_COLORS.indigo).block,
    }));

  const items = picked
    ? [...plans.filter((p) => isOn(p, picked, zone)), ...classesOn(picked)]
    : plans.filter((p) => p.end > now);
  const off = picked ? exceptions.get(picked) : undefined;

  return (
    <main className="flex flex-col gap-5 px-4 pt-2">
      <PageHeader
        title={monthLabel(month, today)}
        actions={
          <MonthArrows
            month={month}
            onChange={(next) => {
              setMonth(next);
              setPicked(null);
            }}
          />
        }
      />

      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-2 lg:items-start lg:gap-10">
        <MonthGrid month={month} today={today} marks={marks} picked={picked} onPick={setPicked} />

        <div>
          {events.error && <Notice tone="warning" className="mb-3">{events.error}</Notice>}
          {published.error && <Notice tone="warning" className="mb-3">{published.error}</Notice>}
          {events.loading && !events.data ? (
            <Spinner inline label="Loading your calendar" />
          ) : (
            <Section title={picked ? formatDateKey(picked, 'long') : 'Coming up'} tour="agenda">
              {off?.weekday === null && <p className="mb-2 rounded-xl bg-free-dim px-4 py-3 text-base text-free">{off.reason}. No classes.</p>}
              {(items.length > 0 || !off) && (
                <AgendaList
                  items={items}
                  timeZone={zone}
                  dated={!picked}
                  emptyText={picked ? 'Nothing on. You’re free.' : 'No plans this month. Find a time with your friends.'}
                />
              )}
            </Section>
          )}
        </div>
      </div>
    </main>
  );
}

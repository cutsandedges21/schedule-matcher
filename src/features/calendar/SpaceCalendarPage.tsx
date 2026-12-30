// src/features/calendar/SpaceCalendarPage.tsx
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAsyncData } from '@/lib/useAsyncData';
import { useNow } from '@/lib/useNow';
import { addMonths, monthLabel, monthOf } from '@/domain/month';
import { browserTimeZone, epochToZoned, formatDateKey, timeZoneCity, todayIn, zonedToEpoch } from '@/domain/zonedTime';
import { buttonClassName } from '@/components/Button';
import { Notice, Section } from '@/components/Layout';
import Spinner from '@/components/Spinner';
import { useSpace } from '@/features/spaces/SpaceLayout';
import { listSpaceEvents } from '@/features/events/api';
import { listPolls } from '@/features/polls/api';
import AgendaList from './AgendaList';
import { eventItems, planMarks, proposedItems } from './agenda';
import MonthGrid, { MonthArrows } from './MonthGrid';

export default function SpaceCalendarPage() {
  const { space, me } = useSpace();
  const zone = space.timezone;
  const now = useNow();
  const today = todayIn(zone, now);
  const [month, setMonth] = useState(() => monthOf(today));
  const [picked, setPicked] = useState<string | null>(null);

  const from = zonedToEpoch(month, 0, zone);
  const to = zonedToEpoch(addMonths(month, 1), 0, zone);
  const events = useAsyncData(
    () => listSpaceEvents(space.id, new Date(from).toISOString(), new Date(to).toISOString()),
    [space.id, month],
    'Could not load the calendar.',
    `events:${space.id}:${month}`
  );
  const polls = useAsyncData(() => listPolls(space.id), [space.id], 'Could not load proposed times.', `polls:${space.id}`);

  const all = [
    ...eventItems(events.data ?? [], from, to, me.userId),
    ...proposedItems(polls.data ?? [], from, to, now),
  ];
  const items = all.filter((item) => (picked ? epochToZoned(item.start, zone).date === picked : item.end > now));

  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-2 lg:items-start lg:gap-10">
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <p className="text-heading font-medium" aria-live="polite">
            {monthLabel(month, today)}
          </p>
          <MonthArrows
            month={month}
            onChange={(next) => {
              setMonth(next);
              setPicked(null);
            }}
          />
        </div>
        <MonthGrid month={month} today={today} marks={planMarks(all, zone)} picked={picked} onPick={setPicked} />
      </div>

      <div className="flex flex-col gap-4">
        {events.error && <Notice tone="warning">{events.error}</Notice>}
        {events.loading && !events.data ? (
          <Spinner inline label="Loading the calendar" />
        ) : (
          <Section title={picked ? formatDateKey(picked, 'long') : 'Coming up'}>
            <AgendaList
              items={items}
              timeZone={zone}
              dated={!picked}
              emptyText={picked ? 'Nothing planned.' : 'Nothing planned this month.'}
            />
          </Section>
        )}

        <div className="flex gap-2">
          <Link to={`/spaces/${space.id}/availability`} className={buttonClassName('primary', 'flex-1')}>
            Find a time
          </Link>
          <Link to={`/spaces/${space.id}/events/new`} className={buttonClassName('secondary', 'flex-1')}>
            New event
          </Link>
        </div>

        {/* Only worth saying when it is not the clock on their wall. */}
        {zone !== browserTimeZone() && (
          <p className="text-sm text-muted">Times are in {timeZoneCity(zone)} time.</p>
        )}
      </div>
    </div>
  );
}

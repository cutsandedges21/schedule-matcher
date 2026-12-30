// src/features/compare/PlanPage.tsx
import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { throwIfError, messageOf } from '@/lib/supabaseErrors';
import { useAsyncData } from '@/lib/useAsyncData';
import { useBusyAction } from '@/lib/useBusyAction';
import { useAuth } from '@/features/auth/AuthProvider';
import { useFriends } from '@/features/friends/useFriends';
import { useClassCalendar } from '@/features/school/useClassCalendar';
import { createSpace, inviteByUsername, listMySpaces } from '@/features/spaces/api';
import { spaceColor } from '@/features/spaces/spaceColor';
import { friendDays, myDays, type ClassCalendar } from '@/domain/classDays';
import { WEEKDAY_NAMES } from '@/domain/constants';
import { EVENT_TITLE_MAX } from '@/domain/events';
import {
  durationsWithin,
  joinNames,
  parsePlanParams,
  startTimesWithin,
  timeLeft,
  upcomingDates,
  type PlanParams,
} from '@/domain/plan';
import { SPACE_NAME_MAX } from '@/domain/spaces';
import type { MySpace } from '@/domain/spaceMappers';
import { formatDuration, formatMinuteRange, formatMinutes } from '@/domain/time';
import {
  browserTimeZone,
  DEFAULT_TIME_ZONE,
  epochToZoned,
  formatDateKey,
  MINUTE_MS,
  todayIn,
  zonedToEpoch,
  type DateKey,
} from '@/domain/zonedTime';
import type { Interval, Profile } from '@/domain/types';
import AvatarStack from '@/components/AvatarStack';
import BackButton from '@/components/BackButton';
import Button, { buttonClassName } from '@/components/Button';
import Chips from '@/components/Chips';
import EmptyState from '@/components/EmptyState';
import { SelectField, TextField } from '@/components/Field';
import Icon from '@/components/Icon';
import { Notice, Section } from '@/components/Layout';
import Spinner from '@/components/Spinner';
import { useToast } from '@/components/Toast';
import { useNow } from '@/lib/useNow';

interface PlanContext {
  /** My spaces that already contain every friend in the plan, smallest first. */
  spaces: MySpace[];
  /** The zone my weekly classes are in, so the zone the window was found in. */
  zone: string;
}

async function loadContext(viewerId: string, friendIds: string[]): Promise<PlanContext> {
  const [mine, memberships, profile] = await Promise.all([
    listMySpaces(),
    supabase.from('space_members').select('space_id, user_id').in('user_id', friendIds),
    supabase.from('profiles').select('timezone').eq('id', viewerId).maybeSingle(),
  ]);
  throwIfError(memberships.error, 'Could not check which spaces your friends are in.');

  const counts = new Map<string, number>();
  for (const row of (memberships.data ?? []) as { space_id: string }[]) {
    counts.set(row.space_id, (counts.get(row.space_id) ?? 0) + 1);
  }
  return {
    spaces: mine
      .filter((space) => counts.get(space.id) === friendIds.length)
      .sort((a, b) => a.memberCount - b.memberCount),
    zone: (profile.data as { timezone: string | null } | null)?.timezone ?? DEFAULT_TIME_ZONE,
  };
}

/**
 * From "we are all free Mondays 2 to 5" to an event form with the date, time
 * and people already in it. Events live in a space, so the last step is which
 * one: a space everyone is already in, or a new one that invites them.
 */
export default function PlanPage() {
  const [params] = useSearchParams();
  const plan = useMemo(() => parsePlanParams(params), [params]);
  const { session } = useAuth();
  const { friends, loading, error } = useFriends(session?.user.id);
  const { calendar, loading: calendarLoading } = useClassCalendar(todayIn(browserTimeZone(), useNow()));

  if (!plan) {
    return (
      <EmptyState
        title="Nothing to plan"
        body="That link is missing its time. Compare with a friend and pick a window."
        action={<Link to="/compare" className={buttonClassName()}>Compare</Link>}
      />
    );
  }
  if (loading || calendarLoading) return <Spinner label="Loading friends" />;
  if (error) return <EmptyState title="Something went wrong" body={error} />;

  const people = plan.usernames
    .map((username) => friends.find((f) => f.username === username))
    .filter((f): f is NonNullable<typeof f> => f !== undefined);
  if (people.length !== plan.usernames.length) {
    return (
      <EmptyState
        title="Nothing to plan"
        body="You can only plan with friends, and someone in that link is not one yet."
        action={<Link to="/friends" className={buttonClassName()}>Find friends</Link>}
      />
    );
  }

  return <PlanForm plan={plan} people={people} calendar={calendar} viewerId={session!.user.id} />;
}

/** "Dec 29", for where the weekday has already been said. */
const dayOfMonth = (date: DateKey) => formatDateKey(date).replace(/^\w+, /, '');

function PlanForm({
  plan,
  people,
  calendar,
  viewerId,
}: {
  plan: PlanParams;
  people: Pick<Profile, 'id' | 'username' | 'school'>[];
  calendar: ClassCalendar;
  viewerId: string;
}) {
  const navigate = useNavigate();
  const toast = useToast();
  const { busy, run } = useBusyAction();
  const friendIds = people.map((p) => p.id);
  const context = useAsyncData(
    () => loadContext(viewerId, friendIds),
    [viewerId, friendIds.join(',')],
    'Could not load your spaces.'
  );

  const zone = context.data?.zone ?? DEFAULT_TIME_ZONE;
  const now = epochToZoned(Date.now(), zone);
  // A window found in this very week is for that one date, and part of today
  // may be gone. One from the usual week holds on every ordinary week.
  const left: Interval | null = plan.date ? timeLeft(plan.window, plan.date, now) : plan.window;
  const window = left ?? plan.window;
  const changed = useMemo(
    () =>
      new Set([myDays(calendar), ...people.map((p) => friendDays(calendar, p.school))].flatMap((p) => p.days.map((d) => d.date))),
    [calendar, people]
  );

  const durations = durationsWithin(window);
  const [title, setTitle] = useState('');
  const [chosenDuration, setDuration] = useState(60);
  const duration = durations.includes(chosenDuration) ? chosenDuration : durations[durations.length - 1];
  const starts = startTimesWithin(window, duration);
  const [chosenStart, setStart] = useState(starts[0]);
  const start = starts.includes(chosenStart) ? chosenStart : starts[0];
  const dates = plan.date ? [plan.date] : upcomingDates(plan.weekday, now, start, { changed, until: calendar.to });
  const [chosenDate, setDate] = useState(dates[0]);
  const date = dates.includes(chosenDate) ? chosenDate : dates[0];
  const names = joinNames(people.map((p) => `@${p.username}`));

  const compareLink = `/compare?with=${plan.usernames.join(',')}`;

  function openEventForm(spaceId: string) {
    const startsAt = zonedToEpoch(date, start, zone);
    const query = new URLSearchParams({
      start: String(startsAt),
      end: String(startsAt + duration * MINUTE_MS),
      title: title.trim(),
      invite: friendIds.join(','),
    });
    navigate(`/spaces/${spaceId}/events/new?${query}`);
  }

  function startNewSpace() {
    void run(async () => {
      let spaceId: string;
      try {
        spaceId = await createSpace({
          name: people.map((p) => p.username).join(', ').slice(0, SPACE_NAME_MAX),
          kind: 'friends',
          description: '',
          timezone: zone,
        });
      } catch (caught) {
        toast(messageOf(caught, 'Could not create the space.'), 'error');
        return;
      }
      // The space exists either way, so a failed invite is reported and the
      // plan carries on. They can be invited again from Members.
      const results = await Promise.allSettled(people.map((p) => inviteByUsername(spaceId, p.username)));
      const missed = people.filter((_, i) => results[i].status === 'rejected').map((p) => `@${p.username}`);
      if (missed.length > 0) toast(`Could not invite ${joinNames(missed)}. Try again from Members.`, 'error');
      else toast(`Invited ${names}. They see this event once they join.`);
      openEventForm(spaceId);
    });
  }

  const spaces = context.data?.spaces ?? [];

  if (!left || !date) {
    return (
      <EmptyState
        title={left ? 'No date for this yet' : 'That time has passed'}
        body={left ? 'Nobody’s classes look like their usual week any time soon.' : 'Go back and pick another one.'}
        action={<Link to={compareLink} className={buttonClassName()}>Compare</Link>}
      />
    );
  }

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-7 px-4 pt-2">
      <BackButton to={compareLink} />

      <section className="rounded-3xl bg-free p-6 text-night">
        <h1 className="text-title font-medium">
          {plan.date ? (
            <span className="whitespace-nowrap text-[clamp(1.5rem,7.6vw,2.5rem)]">
              {WEEKDAY_NAMES[plan.weekday]}, {dayOfMonth(plan.date)}
            </span>
          ) : (
            WEEKDAY_NAMES[plan.weekday]
          )}
          <br />
          {/* A step smaller, so the longest range still fits on one line of a phone. */}
          <span className="whitespace-nowrap text-[clamp(1.5rem,7.6vw,2.5rem)] tabular-nums">
            {formatMinuteRange(plan.window.start, plan.window.end)}
          </span>
        </h1>
        <div className="mt-6 flex items-center gap-3">
          <AvatarStack usernames={people.map((p) => p.username)} />
          <p className="min-w-0 flex-1 truncate text-base">{joinNames(['You', ...people.map((p) => p.username)])}</p>
        </div>
      </section>

      <TextField
        label="What’s the plan?"
        placeholder="Study session"
        value={title}
        maxLength={EVENT_TITLE_MAX}
        onChange={(e) => setTitle(e.target.value)}
      />

      {!plan.date && (
        <div>
          <p className="mb-2 text-sm text-muted">Which {WEEKDAY_NAMES[plan.weekday]}?</p>
          <Chips label="Which day" value={date} onChange={setDate} options={dates.map((d) => ({ value: d, label: dayOfMonth(d) }))} />
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <SelectField
          label="Starts"
          value={String(start)}
          onChange={(e) => setStart(Number(e.target.value))}
          options={starts.map((s) => ({ value: String(s), label: formatMinutes(s) }))}
        />
        <SelectField
          label="How long"
          value={String(duration)}
          onChange={(e) => setDuration(Number(e.target.value))}
          options={durations.map((d) => ({ value: String(d), label: formatDuration(d) }))}
        />
      </div>

      <Section title="Which space?">
        {context.loading ? (
          <Spinner inline label="Loading spaces" />
        ) : (
          <div className="flex flex-col gap-2">
            {context.error && <Notice tone="warning">{context.error}</Notice>}
            {spaces.slice(0, 5).map((space) => {
              const palette = spaceColor(space.id);
              return (
                <button
                  key={space.id}
                  type="button"
                  disabled={busy}
                  onClick={() => openEventForm(space.id)}
                  className={`flex min-h-[64px] items-center justify-between gap-3 rounded-xl px-5 text-left text-lg font-medium disabled:opacity-40 ${palette.block} ${palette.text}`}
                >
                  <span className="min-w-0 truncate">{space.name}</span>
                  <Icon name="chevron-right" className="h-5 w-5 shrink-0" />
                </button>
              );
            })}
            <Button
              variant={spaces.length > 0 ? 'secondary' : 'primary'}
              className="w-full"
              disabled={busy || context.error !== null}
              onClick={startNewSpace}
            >
              {busy ? 'Setting up…' : people.length === 1 ? 'New space for the two of you' : 'New space for this group'}
            </Button>
          </div>
        )}
      </Section>
    </main>
  );
}

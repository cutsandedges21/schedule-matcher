// src/features/compare/ComparePage.tsx
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { logCompareGroup, logComparePair } from '@/lib/analytics';
import { useNow } from '@/lib/useNow';
import { useAuth } from '@/features/auth/AuthProvider';
import { useFriends } from '@/features/friends/useFriends';
import { useClassCalendar } from '@/features/school/useClassCalendar';
import WhereToMeet from '@/features/sponsors/WhereToMeet';
import { shownClasses, standingOf } from '@/domain/classTerms';
import { breakFor, friendDays, myDays, type ClassCalendar, type PersonDays } from '@/domain/classDays';
import { computeGroupFree, findGroupSharedClasses } from '@/domain/compare';
import {
  ALL_WEEKDAYS,
  DAY_START_MINUTE,
  FREE_END_MINUTE,
  MAX_GROUP_FRIENDS,
  WEEKDAY_NAMES,
  WEEKDAYS,
} from '@/domain/constants';
import { groupWeek } from '@/domain/groupWeek';
import { joinNames } from '@/domain/plan';
import { classItems, dayStatus } from '@/domain/today';
import { buildWeek, isDayOff } from '@/domain/schoolWeek';
import { addDays, TIME_ZONE, epochToZoned, type ZonedParts } from '@/domain/zonedTime';
import type { ClassMeeting, Interval, Profile } from '@/domain/types';
import { buttonClassName } from '@/components/Button';
import EmptyState from '@/components/EmptyState';
import { Notice, PageHeader, Section } from '@/components/Layout';
import SegmentedControl from '@/components/SegmentedControl';
import Spinner from '@/components/Spinner';
import FreeList from './FreeList';
import FriendRow from './FriendRow';
import Lanes from './Lanes';
import { shortName, type ComparePerson } from './people';
import { recallGroup, rememberGroup } from './lastGroup';
import RightNow, { type FriendNow } from './RightNow';
import { useGroupSchedules } from './useGroupSchedules';
import WeekStrip from './WeekStrip';

/**
 * How long a selection has to hold still before it counts as the group the
 * student meant. Long enough to cover the gap between two deliberate taps in
 * the picker, short enough that nobody navigates away before it fires.
 */
const GROUP_LOG_SETTLE_MS = 2500;

/**
 * "Who's free?", for one friend or five.
 *
 * The group lives in the address — `/compare?with=alice,bob`, or
 * `/compare/alice` from a friend's card — so it can be shared as a link, and it
 * is remembered between visits. Anybody in the address who is not currently an
 * accepted friend is dropped: their classes would come back empty under RLS
 * and quietly make the group look freer than it is.
 */
export default function ComparePage() {
  const { username } = useParams<{ username: string }>();
  const { session, profile } = useAuth();
  const viewerId = session?.user.id;
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { friends: allFriends, loading, error } = useFriends(viewerId);

  // Straight from the tab, pick up the group you left. Known before the first
  // drawing, so the page does not open on the list and then change its mind.
  const [last, setLast] = useState(() => (username || params.has('with') ? '' : recallGroup().join(',')));

  const requested = useMemo(() => {
    const raw = username ?? params.get('with') ?? last;
    return [...new Set(raw.split(',').map((s) => s.trim()).filter(Boolean))];
  }, [username, params, last]);

  // The official account is everyone's friend and has no classes, so it only
  // shows up when a link asks for it by name.
  const friends = useMemo(
    () => allFriends.filter((f) => !f.pinned || requested.includes(f.username)),
    [allFriends, requested]
  );

  // Then the address says so too, and from there on it is the one to go by:
  // clearing the last face must not bring the group back.
  useEffect(() => {
    if (!last) return;
    if (params.has('with')) setLast('');
    else setParams({ with: last }, { replace: true });
  }, [last, params, setParams]);

  const ids = useMemo(() => (viewerId ? [viewerId, ...friends.map((f) => f.id)] : []), [viewerId, friends]);
  const schedules = useGroupSchedules(ids);

  const now = epochToZoned(useNow(), TIME_ZONE);
  const { calendar, loading: calendarLoading } = useClassCalendar(now.date);

  // At 2 AM everybody is "free". Say nothing outside the hours we compare.
  const daytime = now.minute >= DAY_START_MINUTE && now.minute < FREE_END_MINUTE;
  const friendsNow: FriendNow[] = friends
    .map((friend) => {
      const classes = schedules.byUser[friend.id] ?? [];
      const theirs = friendDays(calendar, friend.school);
      const standing = standingOf(classes, theirs.showsBy, now.date);
      const unknown = classes.length === 0 || (standing.kind === 'old' && standing.due);
      const exception = theirs.days.find((d) => d.date === now.date) ?? null;
      return {
        friend,
        status: unknown ? null : dayStatus(classItems(shownClasses(classes, theirs.showsBy, now.date), now.weekday, exception), now.minute),
        onBreak: breakFor(theirs, now.date, calendar)?.reason ?? null,
      };
    })
    // Free first, then in class, then no schedule to go by.
    .sort((a, b) => rank(a) - rank(b));
  const freeNow = new Set(daytime ? friendsNow.filter((f) => f.status?.kind === 'free').map((f) => f.friend.id) : []);

  const [day, setDay] = useState(now.weekday);

  if (loading || ((schedules.loading || calendarLoading) && friends.length > 0)) return <Spinner label="Checking who’s free" />;
  if (error) return <EmptyState title="Something went wrong" body={error} />;
  if (schedules.error) return <EmptyState title="Something went wrong" body={schedules.error} />;
  if (friends.length === 0) {
    return (
      <EmptyState
        mood="awake"
        title="Add a friend first"
        body="Then you can see when you’re both free."
        action={
          <Link to="/friends" className={buttonClassName()}>
            Find friends
          </Link>
        }
      />
    );
  }

  const selected = requested
    .map((name) => friends.find((f) => f.username === name))
    .filter((f): f is Profile => f !== undefined)
    .slice(0, MAX_GROUP_FRIENDS);
  const usernames = selected.map((f) => f.username);
  const stranger = username && usernames.length === 0 ? username : null;

  function toggle(name: string) {
    const next = usernames.includes(name) ? usernames.filter((u) => u !== name) : [...usernames, name].slice(0, MAX_GROUP_FRIENDS);
    rememberGroup(next);
    if (username) navigate(next.length > 0 ? `/compare?with=${next.join(',')}` : '/compare', { replace: true });
    else setParams(next.length > 0 ? { with: next.join(',') } : {}, { replace: true });
  }

  const inWeek = (person: Omit<PersonInWeek, 'saved'>): PersonInWeek => ({
    ...person,
    saved: person.classes,
    classes: shownClasses(person.classes, person.calendar.showsBy, now.date),
  });
  const people: PersonInWeek[] = [
    inWeek({
      id: viewerId ?? 'me',
      name: 'You',
      username: profile?.username ?? 'you',
      classes: schedules.byUser[viewerId ?? ''] ?? [],
      calendar: myDays(calendar),
    }),
    ...selected.map((f) => inWeek({
      id: f.id,
      name: shortName(f),
      username: f.username,
      classes: schedules.byUser[f.id] ?? [],
      calendar: friendDays(calendar, f.school),
    })),
  ];

  return (
    <main className="flex flex-col gap-6 pt-2">
      <div className="px-4">
        <PageHeader
          title="Who’s free?"
          subtitle={
            freeNow.size > 0
              ? `${freeNow.size} of ${friends.length} ${friends.length === 1 ? 'friend is' : 'friends are'} free right now.`
              : 'Pick friends to line up your weeks.'
          }
        />
      </div>

      {/* The faces come in once somebody is picked; until then the list below is the picker. */}
      {selected.length > 0 && (
        <FriendRow friends={friendsNow.map((f) => f.friend)} selected={usernames} freeNow={freeNow} onToggle={toggle} />
      )}

      {stranger && (
        <Notice className="mx-4">
          You and @{stranger} aren&rsquo;t friends yet.{' '}
          <Link to="/friends" className="font-semibold text-ink underline underline-offset-4">
            Add them
          </Link>{' '}
          to see when you&rsquo;re both free.
        </Notice>
      )}

      {selected.length === 0 ? (
        <div className="px-4">
          <RightNow friends={friendsNow} onPick={toggle} />
          <p className="mt-4 text-base text-muted">Tap a friend to see when you&rsquo;re both free. Then add more.</p>
        </div>
      ) : (
        <Results
          key={viewerId}
          people={people}
          range={calendar}
          now={now}
          usernames={usernames}
          schools={selected.map((f) => f.school)}
          day={day}
          onDay={setDay}
          viewerId={viewerId}
          pair={Boolean(username)}
        />
      )}
    </main>
  );
}

const rank = ({ status }: FriendNow) => (status === null ? 2 : status.kind === 'free' ? 0 : 1);

type PersonInWeek = ComparePerson & {
  calendar: PersonDays;
  /** Everything they have saved. `classes` is empty while that is another term's. */
  saved: ClassMeeting[];
};

function Results({
  people,
  range,
  now,
  usernames,
  schools,
  day,
  onDay,
  viewerId,
  pair,
}: {
  /** You first, everybody with their usual week. */
  people: PersonInWeek[];
  /** The dates the calendar was read for. */
  range: Pick<ClassCalendar, 'from' | 'to'>;
  now: ZonedParts;
  usernames: string[];
  /** The friends' schools, which decide whose sponsors show if the viewer has none. */
  schools: (string | null)[];
  day: number;
  onDay: (day: number) => void;
  viewerId: string | undefined;
  /** Opened from a friend's card, which the analytics count separately. */
  pair: boolean;
}) {
  // Phase 0 analytics, sized for §6 of the monetization spec. The group size is
  // debounced, because the selection changes on every tap and logging eagerly
  // would record 1, then 2, then 3 as somebody assembles a group of three. Each
  // distinct size is recorded once per visit.
  const logged = useRef<Set<number>>(new Set());
  const size = usernames.length;
  useEffect(() => {
    if (!viewerId) return;
    if (pair) {
      logComparePair(viewerId);
      return;
    }
    if (logged.current.has(size)) return;
    const timer = setTimeout(() => {
      logged.current.add(size);
      logCompareGroup(viewerId, size);
    }, GROUP_LOG_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [viewerId, pair, size]);

  // The week as it really runs. The usual one is a tap away, but only when the
  // calendar makes them different.
  const { monday, running, note } = groupWeek(
    people.map((p) => ({ ...p, hasClasses: p.saved.length > 0, name: p.id === viewerId ? 'you' : p.name })),
    now.date,
    range
  );
  const [view, setView] = useState<'real' | 'usual'>('real');
  // Somebody between two terms has no usual week to show.
  const hidden = people.some((p) => p.classes.length < p.saved.length);
  const dated = note !== null && (hidden || view === 'real');
  const shownPeople: ComparePerson[] = dated ? people.map((p, i) => ({ ...p, classes: running[i] })) : people;

  const everyClass = [...people, ...shownPeople].flatMap((p) => p.classes);
  const days = ALL_WEEKDAYS.filter((d) => d <= WEEKDAYS.length || everyClass.some((c) => c.days.includes(d)));
  const shownDay = days.some((d) => d === day) ? day : days[0];
  const freeByDay: Record<number, Interval[]> = {};
  for (const d of days) freeByDay[d] = computeGroupFree(shownPeople.map((p) => p.classes), d);

  const shared = findGroupSharedClasses(people);
  const together = [...new Map(shared.map((s) => [`${s.name}|${s.memberIds.join()}`, s])).values()];
  // Classes a group shares but stored at different times: one of those
  // schedules was read wrong, and only the students know which.
  const mismatched = [...new Set(shared.filter((s) => !s.timesMatch).map((s) => s.name))];
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? '';
  // Somebody with no saved schedule reads as free all week. Say so instead of
  // letting the lime lie by omission.
  // Between terms their days are known to be off, so nothing is missing.
  const from = monday > now.date ? monday : now.date;
  const missing = people.filter(
    (p) =>
      p.classes.length === 0 &&
      (p.saved.length === 0 ||
        buildWeek(monday, p.calendar.days).some((d) => d.weekday <= WEEKDAYS.length && d.date >= from && !isDayOff(d)))
  );

  return (
    <div className="flex flex-col gap-6 px-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-10">
      <div className="flex flex-col gap-6">
        {missing.length > 0 && (
          <Notice tone="warning">
            {missing.length === 1 && missing[0].id === viewerId ? (
              <>
                You haven&rsquo;t added your {missing[0].saved.length > 0 && 'new '}classes, so you count as free all week.{' '}
                <Link to="/upload" className="font-semibold underline underline-offset-4">
                  Add them
                </Link>
              </>
            ) : (
              <>No schedule yet for {joinNames(missing.map((p) => (p.id === viewerId ? 'you' : p.name)))}, so that counts as free.</>
            )}
          </Notice>
        )}

        {note && (
          <div className="flex flex-col gap-3">
            <p className="text-base text-muted">{note}</p>
            {!hidden && (
              <SegmentedControl
                label="Which week"
                value={view}
                onChange={setView}
                options={[
                  { value: 'real', label: monday > now.date ? 'Next week' : 'This week' },
                  { value: 'usual', label: 'Usual week' },
                ]}
              />
            )}
          </div>
        )}

        <WeekStrip days={days} freeByDay={freeByDay} selected={shownDay} onSelect={onDay} />

        <Section tour="free-times" title={people.length === 2 ? `Both free ${WEEKDAY_NAMES[shownDay]}` : `All free ${WEEKDAY_NAMES[shownDay]}`}>
          <FreeList
            day={shownDay}
            windows={freeByDay[shownDay]}
            usernames={usernames}
            count={people.length}
            date={dated ? addDays(monday, shownDay - 1) : null}
            now={now}
          />
        </Section>

        <WhereToMeet group={schools} show={freeByDay[shownDay].length > 0} />
      </div>

      <div className="flex flex-col gap-6">
        <Section tour="everyones-day" title={`Everyone’s ${WEEKDAY_NAMES[shownDay]}`}>
          <div className="mt-2">
            {/* A class tapped open in one week may not run in the other. */}
            <Lanes key={dated ? 'real' : 'usual'} people={shownPeople} day={shownDay} windows={freeByDay[shownDay]} />
          </div>
        </Section>

        {mismatched.length > 0 && (
          <Notice tone="warning">
            You have different times saved for {joinNames(mismatched)}. One schedule was read wrong, so check yours and ask
            them to check theirs.
          </Notice>
        )}

        {together.length > 0 && (
          <Section title="Classes together" tour="together">
            <ul className="flex flex-col gap-2">
              {together.map((s) => (
                <li key={`${s.name}-${s.memberIds.join()}`} className="rounded-xl bg-surface px-5 py-3.5">
                  <p className="text-base font-medium">{s.name}</p>
                  <p className="text-sm text-muted">{joinNames(s.memberIds.map(nameOf))}</p>
                </li>
              ))}
            </ul>
          </Section>
        )}
      </div>
    </div>
  );
}

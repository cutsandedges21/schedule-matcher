// src/features/home/HomePage.tsx
import { Link } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import { useFriends } from '@/features/friends/useFriends';
import { useSchedule } from '@/features/schedule/useSchedule';
import { shownClasses, standingOf } from '@/domain/classTerms';
import { useMyTerms } from '@/features/school/useMyTerms';
import { useAsyncData } from '@/lib/useAsyncData';
import { useNow } from '@/lib/useNow';
import { CLASS_COLORS } from '@/domain/color';
import { classItems, dayStatus, type DayItem } from '@/domain/today';
import { formatMinutes } from '@/domain/time';
import { TIME_ZONE, epochToZoned, formatDateKey, formatRangeIn } from '@/domain/zonedTime';
import { eventPath, occurrencesInRange, responseOf, type Occurrence } from '@/domain/events';
import { isOverdue } from '@/domain/tasks';
import { relativeDue } from '@/domain/relativeTime';
import { buttonClassName } from '@/components/Button';
import DateChip from '@/components/DateChip';
import { Badge, Notice, Section, rowClassName, type BadgeTone } from '@/components/Layout';
import Spinner from '@/components/Spinner';
import Tile from '@/components/Tile';
import TwoLines from '@/components/TwoLines';
import CourseworkSection from '@/features/coursework/CourseworkSection';
import ScheduleOffer, { useScheduleOffer } from '@/features/coursework/ScheduleOffer';
import { useCoursework } from '@/features/coursework/api';
import { listMyInvitations, listMySpaces } from '@/features/spaces/api';
import { listMyEvents } from '@/features/events/api';
import { listMyTasks } from '@/features/tasks/api';
import { listOpenPolls, myVotedPollIds } from '@/features/polls/api';
import { listMyClassDays } from '@/features/school/api';
import PushOffer from '@/features/notifications/PushOffer';
import NowCard, { AddScheduleCard } from './NowCard';

const DAY = 86_400_000;
/** "Due soon" on Home: today and the next two days. */
const SOON_MS = 3 * DAY;

interface Ask {
  key: string;
  to: string;
  title: string;
  detail: string;
  /** What tapping it is for. */
  action: string;
  tone: BadgeTone;
}

/**
 * One question first: am I free right now? Then who else is, then what needs an
 * answer. Every other section is left out when it is empty, so a quiet day is a
 * short page. Each part loads on its own, so one slow or failing piece never
 * blanks the rest.
 */
export default function HomePage() {
  const { session, profile } = useAuth();
  const userId = session?.user.id ?? '';
  const now = useNow();
  const zone = TIME_ZONE;
  const today = epochToZoned(now, zone);

  const schedule = useSchedule(userId);
  const { terms, loading: termsLoading } = useMyTerms();
  const standing = standingOf(schedule.classes, terms, today.date);
  const loading = schedule.loading || (termsLoading && schedule.classes.length > 0);
  const omnivox = Boolean(useCoursework().data);
  const found = useScheduleOffer(schedule.classes);
  const friends = useFriends(userId);
  // Quietly absent on failure: today then reads as an ordinary weekday.
  const classDay = useAsyncData(() => listMyClassDays(today.date, today.date), [today.date, profile?.school], '', `calendar:${profile?.school}:${today.date}`);
  const spaces = useAsyncData(listMySpaces, [], 'Could not load your spaces.', 'spaces:mine');
  const invitations = useAsyncData(listMyInvitations, [], 'Could not load your invitations.', 'spaces:invitations');
  const events = useAsyncData(
    () => listMyEvents(new Date(now).toISOString(), new Date(now + 14 * DAY).toISOString()),
    [],
    'Could not load your plans.',
    'events:next'
  );
  const tasks = useAsyncData(() => listMyTasks(userId), [userId], 'Could not load your tasks.', 'tasks:mine');
  const polls = useAsyncData(listOpenPolls, [], 'Could not load polls.', 'polls:open');
  const voted = useAsyncData(myVotedPollIds, [], 'Could not load your votes.', 'polls:voted');

  // Confirmed plans I have not turned down, next 7 days.
  const plans = occurrencesInRange(events.data ?? [], now, now + 7 * DAY).filter((o) => {
    const response = responseOf(o.event, userId);
    return o.event.status === 'confirmed' && response !== null && response !== 'declined';
  });

  const exception = classDay.data?.[0] ?? null;
  const items = [
    ...(loading ? [] : classItems(shownClasses(schedule.classes, terms, today.date), today.weekday, exception)),
    ...plans.filter((o) => responseOf(o.event, userId) === 'going').flatMap((o) => planItem(o, today.date, zone)),
  ].sort((a, b) => a.startMinute - b.startMinute);

  const laterPlans = plans.filter((o) => !items.some((i) => i.key === planKey(o)));

  const asks: Ask[] = [
    ...friends.requests
      .filter((r) => r.direction === 'incoming')
      .map((r) => ({
        key: `f-${r.id}`,
        to: '/friends',
        title: `@${r.profile.username}`,
        detail: 'Wants to be friends',
        action: 'Accept',
        tone: 'purple' as const,
      })),
    ...(invitations.data ?? []).map((i) => ({
      key: `i-${i.id}`,
      to: '/spaces',
      title: i.spaceName,
      detail: i.invitedByUsername ? `@${i.invitedByUsername} invited you` : 'You are invited',
      action: 'Join',
      tone: 'purple' as const,
    })),
    ...plans
      .filter((o) => responseOf(o.event, userId) === 'pending')
      .map(({ event, start, end }) => ({
        key: `e-${event.id}-${start}`,
        to: eventPath(event),
        title: event.title,
        detail: formatRangeIn(start, end, zone),
        action: 'Reply',
        tone: 'blue' as const,
      })),
    ...(voted.data ? (polls.data ?? []).filter((p) => !voted.data!.has(p.id)) : []).map((poll) => ({
      key: `p-${poll.id}`,
      to: `/spaces/${poll.spaceId}/polls/${poll.id}`,
      title: poll.question,
      detail: poll.spaceName ?? 'Poll',
      action: 'Vote',
      tone: 'blue' as const,
    })),
    ...(tasks.data ?? [])
      .filter((t) => t.status !== 'done' && t.dueAt !== null && (isOverdue(t, now) || t.dueAt <= now + SOON_MS))
      .sort((a, b) => (a.dueAt ?? 0) - (b.dueAt ?? 0))
      .map((task) => {
        const late = isOverdue(task, now);
        return {
          key: `t-${task.id}`,
          to: `/spaces/${task.spaceId}/tasks?task=${task.id}`,
          title: task.title,
          detail: task.spaceName ?? 'Task',
          action: late ? 'Late' : `Due ${relativeDue(task.dueAt as number, now)}`,
          tone: late ? ('red' as const) : ('yellow' as const),
        };
      }),
  ];

  const openTasks = (tasks.data ?? []).filter((t) => t.status !== 'done').length;
  // Last term's classes stop counting once next term's should be in.
  const due = standing.kind === 'old' && standing.due;
  const hasSchedule = schedule.classes.length > 0 && !due;
  // Everyone is friends with the official (pinned) account from day one.
  const noFriends = !friends.loading && !friends.error && friends.friends.every((f) => f.pinned);
  // Somebody who could send them something. Never on day one.
  const inTouch =
    friends.friends.some((f) => !f.pinned) ||
    friends.requests.length > 0 ||
    (spaces.data ?? []).length > 0 ||
    (invitations.data ?? []).length > 0;

  return (
    <main className="flex flex-col gap-6 px-4 pt-2 lg:grid lg:grid-cols-2 lg:items-start lg:gap-8">
      <div className="flex flex-col gap-3">
        {loading ? (
          // As tall as the card that replaces it, so nothing below jumps.
          <div className="flex min-h-[18rem] items-center justify-center rounded-3xl bg-surface">
            <Spinner inline />
          </div>
        ) : schedule.error ? (
          <Notice tone="warning">{schedule.error}</Notice>
        ) : hasSchedule ? (
          <NowCard
            status={dayStatus(items, today.minute)}
            dayOff={exception?.weekday === null ? exception.reason : null}
            date={formatDateKey(today.date)}
            hour={Math.floor(today.minute / 60)}
          />
        ) : (
          !found && <AddScheduleCard omnivox={omnivox} again={due} />
        )}
        {found && !schedule.loading && !schedule.error && <ScheduleOffer found={found} hasClasses={hasSchedule} />}

        {noFriends ? (
          <Link to="/friends" className={buttonClassName(hasSchedule ? 'primary' : 'secondary', 'w-full')}>
            Add your friends
          </Link>
        ) : (
          <Link to="/compare" className={buttonClassName(hasSchedule || schedule.loading ? 'primary' : 'secondary', 'w-full')}>
            Who&rsquo;s free?
          </Link>
        )}

        <PushOffer ready={inTouch} />
      </div>

      <div className="flex flex-col gap-6">
        {items.length > 0 && (
          <Section title="Today" tour="today">
            <ul className="flex flex-col gap-2">
              {items.map((item) => (
                <li key={item.key}>
                  <TodayRow item={item} over={item.endMinute <= today.minute} />
                </li>
              ))}
            </ul>
          </Section>
        )}

        <CourseworkSection classes={schedule.classes} now={now} zone={zone} />

        {asks.length > 0 && (
          <Section title="Waiting on you" tour="waiting">
            <ul className="flex flex-col gap-2">
              {asks.slice(0, 4).map((ask) => (
                <li key={ask.key}>
                  <Link to={ask.to} className={rowClassName}>
                    <TwoLines title={ask.title} detail={ask.detail} />
                    <Badge tone={ask.tone}>{ask.action}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {laterPlans.length > 0 && (
          <Section title="Coming up" tour="coming-up">
            <ul className="flex flex-col gap-2">
              {laterPlans.slice(0, 3).map(({ event, start, end }) => (
                <li key={`${event.id}-${start}`}>
                  <Link to={eventPath(event)} className={rowClassName}>
                    <DateChip date={epochToZoned(start, zone).date} />
                    <TwoLines
                      title={event.title}
                      detail={`${formatMinutes(epochToZoned(start, zone).minute)} – ${formatMinutes(epochToZoned(end, zone).minute)}`}
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        )}

        <div className="grid grid-cols-2 gap-2">
          <Tile to="/calendar" icon="calendar" label="Calendar" detail={events.data && `${plans.length} this week`} />
          <Tile
            to="/tasks"
            icon="tasks"
            label="Tasks"
            detail={tasks.data && (openTasks === 0 ? 'All done' : `${openTasks} to do`)}
          />
        </div>
      </div>
    </main>
  );
}

const planKey = ({ event, start }: Occurrence) => `plan-${event.id}-${start}`;

/** A plan as part of today's list; nothing when it is on another day. */
function planItem(o: Occurrence, today: string, zone: string): DayItem[] {
  const start = epochToZoned(o.start, zone);
  const end = epochToZoned(o.end, zone);
  if (start.date > today || end.date < today) return [];
  return [
    {
      key: planKey(o),
      kind: 'plan',
      title: o.event.title,
      where: o.event.location,
      startMinute: start.date < today ? 0 : start.minute,
      endMinute: end.date > today ? 1440 : end.minute,
      color: null,
      href: eventPath(o.event),
    },
  ];
}

function TodayRow({ item, over }: { item: DayItem; over: boolean }) {
  const palette = over
    ? { block: 'bg-surface', text: 'text-muted' }
    : item.color
      ? (CLASS_COLORS[item.color] ?? CLASS_COLORS.indigo)
      : { block: 'bg-ink', text: 'text-night' };
  const className = `flex min-h-[60px] items-center justify-between gap-3 rounded-xl px-5 py-3 ${palette.block} ${palette.text}`;
  const body = (
    <>
      <span className="min-w-0">
        <span className={`block truncate text-lg font-medium leading-tight ${over ? 'line-through' : ''}`}>{item.title}</span>
        {item.where && <span className="block truncate text-sm leading-tight">{item.where}</span>}
      </span>
      <span className="shrink-0 text-base font-medium tabular-nums">{formatMinutes(item.startMinute)}</span>
    </>
  );
  return item.href ? (
    <Link to={item.href} className={className}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

// src/features/friends/FriendSchedulePage.tsx
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import { friendScheduleKey, loadFriendSchedule } from './friendSchedule';
import { removeFriend } from './useFriends';
import { standingOf } from '@/domain/classTerms';
import { friendDays, myDays, weekFor } from '@/domain/classDays';
import { TIME_ZONE, todayIn } from '@/domain/zonedTime';
import { shortName } from '@/features/compare/people';
import BreakCard, { UsualWeekNote } from '@/features/schedule/BreakCard';
import ScheduleGrid from '@/features/schedule/ScheduleGrid';
import { useClassCalendar } from '@/features/school/useClassCalendar';
import Spinner from '@/components/Spinner';
import EmptyState from '@/components/EmptyState';
import SchoolChip from '@/features/theme/SchoolChip';
import Avatar from '@/components/Avatar';
import Button, { buttonClassName } from '@/components/Button';
import { useConfirm } from '@/components/ConfirmDialog';
import { useToast } from '@/components/Toast';
import { useAsyncData } from '@/lib/useAsyncData';
import { useBusyAction } from '@/lib/useBusyAction';
import { useNow } from '@/lib/useNow';
import BackButton from '@/components/BackButton';

export default function FriendSchedulePage() {
  const { username = '' } = useParams<{ username: string }>();
  const { session } = useAuth();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();
  const { busy, run } = useBusyAction();
  /** Whose usual week was asked for during a break. By id, so the next friend starts at their own. */
  const [usualFor, setUsualFor] = useState<string | null>(null);
  const today = todayIn(TIME_ZONE, useNow());
  const { calendar, loading: calendarLoading } = useClassCalendar(today);

  const viewerId = session!.user.id;
  const { data: found, loading } = useAsyncData(
    () => loadFriendSchedule(viewerId, username),
    [viewerId, username],
    undefined,
    friendScheduleKey(username)
  );

  if (loading || (found?.status === 'ready' && found.classes.length > 0 && calendarLoading)) return <Spinner label="Loading schedule" />;
  if (!found) {
    return (
      <EmptyState
        title="Something went wrong"
        body="Could not load that schedule. Check your connection and try again."
      />
    );
  }
  if (found.status === 'not-found') {
    return <EmptyState title="Not found" body="No student with that username." />;
  }
  if (found.status === 'not-friends') {
    return (
      <EmptyState
        title={`@${found.profile.username}`}
        body="You need to be friends to see this schedule."
        action={<Link to="/friends" className={buttonClassName('secondary')}>Find friends</Link>}
      />
    );
  }

  const { profile: who, classes: saved } = found;
  const mine = who.id === viewerId;
  const person = mine ? myDays(calendar) : friendDays(calendar, who.school);
  const standing = standingOf(saved, person.showsBy, today);
  const classes = standing.kind === 'shown' ? saved : [];
  const { week, onBreak } = weekFor(classes, person, today, calendar);
  const usual = usualFor === who.id;

  async function remove() {
    const ok = await confirm({
      title: `Remove @${who.username}?`,
      body: 'You stop seeing each other’s schedules. Either of you can send a new request.',
      confirmLabel: 'Remove',
      destructive: true,
    });
    if (!ok) return;
    void run(async () => {
      try {
        await removeFriend(viewerId, who.id);
        toast(`Removed @${who.username}.`, 'info');
        navigate('/friends', { replace: true });
      } catch (caught) {
        toast(caught instanceof Error ? caught.message : 'Could not remove that friend.', 'error');
      }
    });
  }

  return (
    <main className="flex flex-col gap-4 pt-2">
      <header className="flex flex-col gap-5 px-4">
        <BackButton to="/friends" />
        <div className="flex items-center gap-4">
          <Avatar username={who.username} size="lg" />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[2rem] font-medium leading-tight tracking-[-0.02em]">@{who.username}</h1>
            <p className="flex items-center gap-2 text-base text-muted">
              {who.displayName}
              <SchoolChip school={who.school} />
            </p>
          </div>
        </div>
        {!mine && !who.pinned && (
          <Link to={`/compare/${who.username}`} className={buttonClassName('primary')}>
            When are you both free?
          </Link>
        )}
      </header>

      {saved.length === 0 || (standing.kind === 'old' && standing.due) ? (
        <p className="mx-4 rounded-xl bg-surface px-5 py-4 text-base text-muted">
          {saved.length === 0 ? 'No schedule yet.' : 'No new schedule yet.'}
        </p>
      ) : standing.kind !== 'shown' ? (
        onBreak ? (
          <div className="px-4">
            <BreakCard onBreak={onBreak} name={mine ? undefined : shortName(who)} />
          </div>
        ) : (
          <p className="mx-4 rounded-xl bg-surface px-5 py-4 text-base text-muted">Classes are over.</p>
        )
      ) : onBreak && standing.startsOn ? (
        <div>
          <div className="px-4">
            <UsualWeekNote onBreak={onBreak} />
          </div>
          <ScheduleGrid classes={classes} showDetails showNow={false} />
        </div>
      ) : onBreak && !usual ? (
        <div className="px-4">
          <BreakCard onBreak={onBreak} name={mine ? undefined : shortName(who)} onShowClasses={() => setUsualFor(who.id)} />
        </div>
      ) : onBreak ? (
        <div>
          <div className="px-4">
            <UsualWeekNote onBreak={onBreak} onBack={() => setUsualFor(null)} />
          </div>
          <ScheduleGrid classes={classes} showDetails showNow={false} />
        </div>
      ) : (
        <div>
          <ScheduleGrid classes={classes} week={week} showDetails />
        </div>
      )}

      {/* The official account comes back on its own, so there is nothing to offer. */}
      {!mine && !who.pinned && (
        <Button data-tour="remove-friend" variant="ghost" size="sm" className="mx-4 text-coral" disabled={busy} onClick={() => void remove()}>
          Remove friend
        </Button>
      )}
    </main>
  );
}

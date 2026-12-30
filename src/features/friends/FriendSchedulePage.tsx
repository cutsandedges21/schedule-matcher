// src/features/friends/FriendSchedulePage.tsx
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/features/auth/AuthProvider';
import { areFriends, removeFriend } from './useFriends';
import {
  PROFILE_COLUMNS,
  rowToMeeting,
  rowToProfile,
  type ClassRow,
  type ProfileRow,
} from '@/domain/mappers';
import { friendDays, myDays, weekFor } from '@/domain/classDays';
import { browserTimeZone, todayIn } from '@/domain/zonedTime';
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
import { useBusyAction } from '@/lib/useBusyAction';
import { useNow } from '@/lib/useNow';
import BackButton from '@/components/BackButton';
import type { ClassMeeting, Profile } from '@/domain/types';

type Status = 'loading' | 'not-found' | 'not-friends' | 'error' | 'ready';

export default function FriendSchedulePage() {
  const { username } = useParams<{ username: string }>();
  const { session } = useAuth();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();
  const { busy, run } = useBusyAction();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [classes, setClasses] = useState<ClassMeeting[]>([]);
  const [status, setStatus] = useState<Status>('loading');
  /** Whose usual week was asked for during a break. By id, so the next friend starts at their own. */
  const [usualFor, setUsualFor] = useState<string | null>(null);
  const today = todayIn(browserTimeZone(), useNow());
  const { calendar, loading: calendarLoading } = useClassCalendar(today);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      setStatus('loading');

      const { data: profileRow, error: profileError } = await supabase
        .from('profiles')
        .select(PROFILE_COLUMNS)
        .eq('username', username!)
        .maybeSingle();

      if (cancelled) return;
      if (profileError) { setStatus('error'); return; }
      if (!profileRow) { setStatus('not-found'); return; }

      const found = rowToProfile(profileRow as ProfileRow);

      // `profiles` is world-readable but `classes` is friends-only under RLS —
      // a stranger's profile loads fine while their classes query silently
      // returns []. Check friendship explicitly so we can tell "not friends"
      // apart from "friend genuinely has no schedule yet".
      if (found.id !== session!.user.id) {
        try {
          const friends = await areFriends(session!.user.id, found.id);
          if (cancelled) return;
          if (!friends) { setProfile(found); setStatus('not-friends'); return; }
        } catch {
          if (!cancelled) setStatus('error');
          return;
        }
      }

      const { data: classRows, error: classError } = await supabase
        .from('classes')
        .select('id, user_id, name, instructor, room, course_code, section, days, start_minute, end_minute, color, sort_order')
        .eq('user_id', found.id)
        .order('sort_order');

      if (cancelled) return;
      if (classError) { setStatus('error'); return; }

      setProfile(found);
      setClasses(((classRows ?? []) as ClassRow[]).map(rowToMeeting));
      setStatus('ready');
    }

    void run();
    return () => { cancelled = true; };
  }, [username, session]);

  if (status === 'loading' || (status === 'ready' && classes.length > 0 && calendarLoading)) return <Spinner label="Loading schedule" />;
  if (status === 'not-found') {
    return <EmptyState title="Not found" body="No student with that username." />;
  }
  if (status === 'error') {
    return (
      <EmptyState
        title="Something went wrong"
        body="Could not load that schedule. Check your connection and try again."
      />
    );
  }
  if (status === 'not-friends') {
    return (
      <EmptyState
        title={profile ? `@${profile.username}` : 'Not friends'}
        body="You need to be friends to see this schedule."
        action={<Link to="/friends" className={buttonClassName('secondary')}>Find friends</Link>}
      />
    );
  }

  const who = profile!;
  const mine = who.id === session!.user.id;
  const { week, onBreak } = weekFor(classes, mine ? myDays(calendar) : friendDays(calendar, who.school), today, calendar);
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
        await removeFriend(session!.user.id, who.id);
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

      {classes.length === 0 ? (
        <p className="mx-4 rounded-xl bg-surface px-5 py-4 text-base text-muted">No schedule yet.</p>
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
        <Button variant="ghost" size="sm" className="mx-4 text-coral" disabled={busy} onClick={() => void remove()}>
          Remove friend
        </Button>
      )}
    </main>
  );
}

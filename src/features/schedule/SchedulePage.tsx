// src/features/schedule/SchedulePage.tsx
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import ScheduleOffer, { useScheduleOffer } from '@/features/coursework/ScheduleOffer';
import { useCoursework } from '@/features/coursework/api';
import { useSchedule, saveSchedule } from './useSchedule';
import { useSchoolWeek } from './useSchoolWeek';
import ScheduleGrid from './ScheduleGrid';
import BreakCard, { UsualWeekNote } from './BreakCard';
import EditPanel from './EditPanel';
import MobileEditor from './MobileEditor';
import { useMediaQuery } from '@/lib/useMediaQuery';
import EmptyState from '@/components/EmptyState';
import { Notice } from '@/components/Layout';
import NavRow from '@/components/NavRow';
import Spinner from '@/components/Spinner';
import Button, { buttonClassName } from '@/components/Button';
import { meetingToExtracted, extractedToPreviewMeetings } from '@/domain/mappers';
import { hasUnsavedChanges } from '@/domain/scheduleEdit';
import type { Standing } from '@/domain/classTerms';
import type { ExtractedClass } from '@/domain/types';
import { formatDateKey } from '@/domain/zonedTime';

/** How long the calendar may hold up the timetable. */
const CALENDAR_WAIT_MS = 2000;

export default function SchedulePage() {
  const { session } = useAuth();
  const { classes, loading, error, reload } = useSchedule(session?.user.id);
  const { today, week, onBreak, standing, loading: calendarLoading } = useSchoolWeek(classes);
  const { state } = useLocation();
  const coursework = useCoursework();
  const found = useScheduleOffer(classes);

  // Every hook stays above the `loading` early return below — a hook declared
  // after it would only run on some renders, which React treats as an error.
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<ExtractedClass[]>([]);
  const [baseline, setBaseline] = useState<ExtractedClass[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // The usual timetable instead of the break. UploadPage asks for it, so
  // classes somebody just saved are there to see.
  const [showClasses, setShowClasses] = useState(
    () => (state as { showClasses?: boolean } | null)?.showClasses === true
  );
  const [waited, setWaited] = useState(false);
  const waiting = classes.length > 0 && calendarLoading && !waited;

  // Desktop and mobile render structurally different editors — a panel of every
  // class versus a sheet holding one — so this branch cannot be pure CSS.
  const isDesktop = useMediaQuery('(min-width: 1024px)');

  const dirty = editing && hasUnsavedChanges(draft, baseline);

  // The page opens with the classes it last showed. If newer ones turn up just
  // after Edit was tapped, edit those instead.
  const [seen, setSeen] = useState(classes);
  if (seen !== classes) {
    setSeen(classes);
    if (editing && !dirty && !saving) {
      const latest = classes.map(meetingToExtracted);
      setDraft(latest);
      setBaseline(latest);
    }
  }

  /**
   * Native "leave site?" prompt while there are unsaved edits.
   *
   * Keyed on `dirty` and cleaned up on every change, because a listener left
   * registered after a successful save would warn on every page close for the
   * rest of the session.
   *
   * This covers closing and reloading the tab. It does not cover in-app
   * navigation — clicking Friends mid-edit still discards silently. That gap
   * is accepted in the spec (§8); closing it needs a router-level blocker.
   */
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // Drawing the classes before the calendar answers would flash them at
  // somebody on a break, so wait, but not for long. Once they are up, a late
  // answer adds the note above them and does not take them away.
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => {
      setWaited(true);
      setShowClasses(true);
    }, CALENDAR_WAIT_MS);
    return () => clearTimeout(timer);
  }, [waiting]);

  function startEditing() {
    // `draft` and `baseline` start as the same array. Safe because every edit
    // path builds new objects (ClassCard spreads, ReviewForm maps) rather than
    // mutating in place — so the baseline cannot drift with the draft.
    const initial = classes.map(meetingToExtracted);
    setDraft(initial);
    setBaseline(initial);
    setSaveError(null);
    setEditing(true);
  }

  function cancelEditing() {
    if (dirty && !window.confirm('Discard your changes?')) return;
    setEditing(false);
    setSaveError(null);
  }

  async function handleSave(next: ExtractedClass[]) {
    setSaving(true);
    setSaveError(null);
    try {
      await saveSchedule(next);
      // Reload before leaving edit mode: the grid must go back to showing
      // database rows with real ids, not preview meetings keyed by position.
      await reload();
      setEditing(false);
      setShowClasses(true);
    } catch (caught) {
      // `replace_schedule` is transactional, so a failed save changed nothing.
      // Keep the draft and let them retry.
      setSaveError(caught instanceof Error ? caught.message : 'Could not save your schedule.');
    } finally {
      setSaving(false);
    }
  }

  if (loading || waiting) return <Spinner label="Loading your schedule" />;

  if (editing && !isDesktop) {
    return (
      <MobileEditor
        value={draft}
        onChange={setDraft}
        saving={saving}
        error={saveError}
        onSave={handleSave}
        onCancel={cancelEditing}
      />
    );
  }

  if (editing) {
    return (
      <main>
        <header className="px-4 pt-2">
          <h1 className="text-title font-medium">Edit schedule</h1>
        </header>

        <div className="mt-2 grid gap-6 lg:grid-cols-2">
          {/* ScheduleGrid returns a fragment (DaySelector + the grid), so it
              must be wrapped — dropped in bare, its two children would each
              become a separate grid item and the two-column layout would take
              three cells. It happens to look right today only because
              DaySelector is `lg:hidden` and a display:none element forms no
              grid item; this div means that stays true if it ever isn't. */}
          <div>
            <ScheduleGrid classes={extractedToPreviewMeetings(draft)} />
          </div>
          <div className="px-4">
            <EditPanel
              value={draft}
              onChange={setDraft}
              saving={saving}
              error={saveError}
              onSave={handleSave}
              onCancel={cancelEditing}
            />
          </div>
        </div>
      </main>
    );
  }

  /** Next term's should be in by now, and these are last term's. */
  const due = standing.kind === 'old' && standing.due;
  /** They have Omnivox here, so a screenshot is the backup. */
  const omnivox = Boolean(coursework.data);

  return (
    <main>
      <header className="flex items-center justify-between gap-3 px-4 pt-2">
        <h1 className="text-title font-medium">My schedule</h1>
        {classes.length > 0 && standing.kind !== 'old' && (
          <Button variant="secondary" size="sm" onClick={startEditing}>
            Edit
          </Button>
        )}
      </header>

      {error && <Notice tone="error" className="mx-4 mt-3">{error}</Notice>}
      {found && !error && (
        <div className="mx-4 mt-3">
          <ScheduleOffer found={found} hasClasses={classes.length > 0 && standing.kind !== 'old'} />
        </div>
      )}

      {classes.length === 0 || due ? (
        // Classes that failed to load are not missing, so no invite to add them.
        !error && !found && (omnivox ? (
          <EmptyState
            level={2}
            className="mt-4"
            title={due ? 'Add your new classes' : 'Add your classes'}
            body="Log in to Omnivox and they come in by themselves."
            action={
              <div className="flex flex-col gap-2">
                <Link to="/coursework/connect" className={buttonClassName('primary')}>Get them from Omnivox</Link>
                <Link to="/upload" className={buttonClassName('ghost')}>Upload a screenshot instead</Link>
              </div>
            }
          />
        ) : (
          <EmptyState
            level={2}
            className="mt-4"
            title={due ? 'Add your new classes' : 'Add your classes'}
            body={due ? 'Last semester is over. A screenshot of your new schedule is enough.' : 'A screenshot of your schedule is enough. It takes a minute.'}
            action={<Link to="/upload" className={buttonClassName('primary')}>Upload a screenshot</Link>}
          />
        ))
      ) : standing.kind !== 'shown' ? (
        onBreak ? (
          <div className="mx-4 mt-3">
            <BreakCard onBreak={onBreak} note={betweenTerms(standing)} />
          </div>
        ) : (
          <EmptyState level={2} className="mt-4" title="Classes are over" body={betweenTerms(standing)} />
        )
      ) : onBreak && standing.startsOn ? (
        <>
          <div className="mx-4 mt-3">
            <UsualWeekNote onBreak={onBreak} />
          </div>
          <ScheduleGrid classes={classes} showDetails showNow={false} />
        </>
      ) : onBreak && !showClasses ? (
        <div className="mx-4 mt-3">
          <BreakCard onBreak={onBreak} onShowClasses={() => setShowClasses(true)} />
        </div>
      ) : onBreak ? (
        <>
          <div className="mx-4 mt-3">
            <UsualWeekNote onBreak={onBreak} onBack={() => setShowClasses(false)} />
          </div>
          <ScheduleGrid classes={classes} showDetails showNow={false} />
        </>
      ) : (
        // By date, so an app left open overnight moves to the new day.
        <ScheduleGrid key={today} classes={classes} week={week} showDetails />
      )}

      <div className="mx-4 mt-2 divide-y divide-line overflow-hidden rounded-2xl bg-surface">
        {classes.length > 0 && omnivox && <NavRow to="/coursework/connect" label="Update from Omnivox" description="Log in to see if your classes changed" />}
        {classes.length > 0 && !due && <NavRow to="/upload" label={omnivox ? 'Use a screenshot instead' : 'New schedule'} description="Upload another screenshot" />}
        <NavRow to="/schedule/availability" label="Breaks and hours" description="Days off, busy times, hours you like" />
      </div>
    </main>
  );
}

/** What happens to the classes between two terms. */
function betweenTerms({ kind, from }: Exclude<Standing, { kind: 'shown' }>): string {
  const when = from ? `from ${formatDateKey(from)}` : 'when the semester starts';
  return kind === 'waiting' ? `Your new classes are saved. They show here ${when}.` : `Add your new schedule any time. It shows here ${when}.`;
}

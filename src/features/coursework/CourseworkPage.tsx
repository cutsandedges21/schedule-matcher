// src/features/coursework/CourseworkPage.tsx
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import NotFoundPage from '@/features/error/NotFoundPage';
import { useSchedule } from '@/features/schedule/useSchedule';
import { CATEGORIES, PREVIOUS_DAYS, byWeek, classOf, daysToUpdate, finished, isToDo, previous, shown, upcoming, type Category, type CourseworkItem } from '@/domain/coursework';
import { relativeTime } from '@/domain/relativeTime';
import { browserTimeZone } from '@/domain/zonedTime';
import { messageOf } from '@/lib/supabaseErrors';
import { useNow } from '@/lib/useNow';
import Button, { buttonClassName } from '@/components/Button';
import { useConfirm } from '@/components/ConfirmDialog';
import { InlineEmpty, Notice, PageHeader, Section } from '@/components/Layout';
import MoreOptions from '@/components/MoreOptions';
import Spinner from '@/components/Spinner';
import { useToast } from '@/components/Toast';
import CourseworkRow from './CourseworkRow';
import LaterSection from './LaterSection';
import ScheduleOffer, { useScheduleOffer } from './ScheduleOffer';
import ShowSwitches from './ShowSwitches';
import UpdateCard from './UpdateCard';
import { disconnectCoursework, loadCoursework, setCourseworkDone, showCoursework, useCoursework } from './api';

const PREVIOUS = `${PREVIOUS_DAYS / 7} weeks`;

/** Everything from Omnivox that is still ahead, by week, and what was before. Tapping a row opens it. */
export default function CourseworkPage() {
  const { session } = useAuth();
  const { classes, loading: classesLoading } = useSchedule(session?.user.id);
  const found = useScheduleOffer(classes);
  const { data, loading, error, setData } = useCoursework();
  const [removing, setRemoving] = useState(false);
  const now = useNow();
  const zone = browserTimeZone();
  const toast = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();

  if (loading) return <Spinner label="Loading your due dates" />;
  if (data === undefined) {
    return (
      <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 pt-2">
        <PageHeader title="Tests and due dates" />
        <Notice tone="warning">{error}</Notice>
      </main>
    );
  }
  // Not switched on for this student, so there is no such page.
  if (data === null) return <NotFoundPage />;

  const { sync } = data;
  const items = shown(data.items, sync.hidden);
  const ahead = upcoming(items, now, zone);
  const weeks = byWeek(ahead, now, zone);
  const later = weeks.find((group) => group.title === 'Later');
  const past = previous(items, now, zone);
  const done = finished(items, now, zone);

  function mark(id: string, doneAt: number | null) {
    setData((current) => (current ? { ...current, items: current.items.map((i) => (i.id === id ? { ...i, doneAt } : i)) } : (current ?? null)));
  }

  /** Shown at once, and put back if it could not be saved. */
  async function tick(item: CourseworkItem, doneAt: number | null) {
    mark(item.id, doneAt);
    try {
      await setCourseworkDone(item.id, doneAt);
      if (doneAt !== null) toast('Done', 'success', { label: 'Undo', onPress: () => void tick({ ...item, doneAt }, null) });
    } catch (caught) {
      mark(item.id, item.doneAt);
      toast(messageOf(caught, 'Could not save that. Try again.'), 'error');
    }
  }

  /** Shown at once too. */
  async function show(what: Category, on: boolean) {
    const change = (visible: boolean) =>
      setData((current) => {
        if (!current) return current ?? null;
        const others = current.sync.hidden.filter((c) => c !== what);
        return { ...current, sync: { ...current.sync, hidden: visible ? others : [...others, what] } };
      });
    change(on);
    try {
      await showCoursework(what, on);
      // Not from a class, so none were kept while they were off.
      if (!on || !['event', 'calendar'].includes(what)) return;
      const fresh = await loadCoursework();
      // The items only: another switch may have been tapped meanwhile.
      if (fresh) setData((current) => (current ? { ...current, items: fresh.items } : fresh));
      if (fresh && !fresh.items.some((i) => i.kind === what)) toast(`${CATEGORIES.find((c) => c.id === what)?.label} will come in with your next update`);
    } catch (caught) {
      change(!on);
      toast(messageOf(caught, 'Could not save that. Try again.'), 'error');
    }
  }

  async function remove() {
    const sure = await confirm({
      title: 'Remove your Omnivox data?',
      body: 'Your tests and due dates are deleted from Schedule Matcher and stop updating. Nothing changes in Omnivox.',
      confirmLabel: 'Remove',
      destructive: true,
    });
    if (!sure) return;
    setRemoving(true);
    try {
      await disconnectCoursework();
      toast('Your Omnivox data is removed');
      navigate('/');
    } catch (caught) {
      setRemoving(false);
      toast(messageOf(caught, 'Could not remove your Omnivox data. Try again.'), 'error');
    }
  }

  const daysLeft = daysToUpdate(sync, now);

  const plainRow = (item: CourseworkItem) => <CourseworkRow key={item.id} item={item} course={classOf(item, classes)} now={now} zone={zone} />;
  const row = (item: CourseworkItem) =>
    isToDo(item) ? (
      <CourseworkRow key={item.id} item={item} course={classOf(item, classes)} now={now} zone={zone} onTick={(...args) => void tick(...args)} />
    ) : (
      plainRow(item)
    );

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 pt-2">
      <PageHeader
        title="Tests and due dates"
        subtitle={sync.lastOkAt === null ? 'From Omnivox. Nothing added yet.' : `From Omnivox. Updated ${relativeTime(sync.lastOkAt, now)}.`}
      />

      {sync.status === 'error' && (
        <Notice tone="warning">
          {sync.lastOkAt === null ? 'We could not read your dates from Omnivox. Try again later.' : 'The last update did not work, so these are the dates from before.'}
        </Notice>
      )}
      {error && <Notice tone="warning">{error}</Notice>}

      {daysLeft === null ? (
        <Link to="/coursework/connect" className={buttonClassName('primary', 'w-full')}>
          Connect Omnivox
        </Link>
      ) : (
        <UpdateCard daysLeft={daysLeft} />
      )}

      {found && !classesLoading && <ScheduleOffer found={found} hasClasses={classes.length > 0} />}

      {sync.lastOkAt !== null && <ShowSwitches hidden={sync.hidden} onShow={(...args) => void show(...args)} />}

      {sync.lastOkAt !== null && (
        <MoreOptions label="Previous" summary={`Last ${PREVIOUS}`}>
          {past.length > 0 ? (
            <ul className="-mx-4 flex flex-col">{past.map(plainRow)}</ul>
          ) : (
            <p className="text-base text-muted">Nothing in the last {PREVIOUS}.</p>
          )}
        </MoreOptions>
      )}

      {ahead.length > 0 && (
        <p className="text-sm text-muted">{ahead.some(isToDo) ? 'Tap one to read it all or mark it done.' : 'Tap one to read it all.'}</p>
      )}
      {weeks
        .filter((group) => group.title !== 'Later')
        .map((group) => (
          <Section key={group.title} title={group.title}>
            <ul className="flex flex-col gap-2">{group.items.map(row)}</ul>
          </Section>
        ))}
      {(later || sync.lastOkAt !== null) && (
        <LaterSection>
          {later ? (
            <ul className="flex flex-col gap-2">{later.items.map(row)}</ul>
          ) : (
            <InlineEmpty>{ahead.length === 0 ? 'Nothing coming up.' : 'Nothing later.'}</InlineEmpty>
          )}
        </LaterSection>
      )}
      {ahead.length === 0 && sync.lastOkAt === null && <InlineEmpty>Nothing coming up.</InlineEmpty>}

      <p className="text-sm text-muted">Only shows what your teachers post. Check your course outline too.</p>

      {done.length > 0 && (
        <MoreOptions label="Done" summary={`${done.length} finished`}>
          <ul className="-mx-4 flex flex-col">{done.map(row)}</ul>
        </MoreOptions>
      )}

      <Button variant="ghost" size="sm" disabled={removing} onClick={() => void remove()} className="mt-2 text-coral">
        {removing ? 'Removing…' : 'Remove my Omnivox data'}
      </Button>
    </main>
  );
}

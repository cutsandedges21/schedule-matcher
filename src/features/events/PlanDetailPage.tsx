// src/features/events/PlanDetailPage.tsx
import { Link, Navigate, useParams } from 'react-router-dom';
import { eventPath } from '@/domain/events';
import { useAsyncData } from '@/lib/useAsyncData';
import { useAuth } from '@/features/auth/AuthProvider';
import BackButton from '@/components/BackButton';
import { buttonClassName } from '@/components/Button';
import EmptyState from '@/components/EmptyState';
import Spinner from '@/components/Spinner';
import EventDetail from './EventDetail';
import { getEvent, listPeople } from './api';

/** A plan in no space. Only the people on it can open it. */
export default function PlanDetailPage() {
  const { eventId = '' } = useParams<{ eventId: string }>();
  const { session } = useAuth();
  const event = useAsyncData(() => getEvent(eventId), [eventId], 'Could not load this plan.', `events:one:${eventId}`);
  const plan = event.data;
  const ids = plan ? [...new Set([...plan.attendees.map((a) => a.userId), ...(plan.organizerId ? [plan.organizerId] : [])])].sort() : null;
  const people = useAsyncData(
    async () => (ids ? listPeople(ids) : undefined),
    [ids?.join(',')],
    'Could not load who is on this plan.',
    ids ? `friends:on:${ids.join(',')}` : undefined
  );

  // Nobody is named before the names are here, unless they will not come.
  if (event.loading || (plan && !people.data && !people.error)) return <Spinner label="Loading the plan" />;

  // The same words for one that is gone and one they are not on.
  if (!plan) {
    return (
      <EmptyState
        title="Plan not found"
        body={event.error ?? 'It may have been deleted, or you are not on it.'}
        action={<Link to="/calendar" className={buttonClassName()}>Your calendar</Link>}
      />
    );
  }
  if (plan.spaceId !== null) return <Navigate to={eventPath(plan)} replace />;

  return (
    <main className="flex flex-col gap-5 px-4 pt-2">
      <BackButton to="/calendar" />
      <EventDetail event={event} spaceId={null} people={people.data ?? []} meId={session!.user.id} role={null} />
    </main>
  );
}

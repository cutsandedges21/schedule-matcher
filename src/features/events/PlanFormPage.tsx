// src/features/events/PlanFormPage.tsx
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useAsyncData } from '@/lib/useAsyncData';
import { useAuth } from '@/features/auth/AuthProvider';
import { useFriends } from '@/features/friends/useFriends';
import BackButton from '@/components/BackButton';
import { buttonClassName } from '@/components/Button';
import EmptyState from '@/components/EmptyState';
import Spinner from '@/components/Spinner';
import EventForm, { draftFromEvent, draftFromParams, invitedFromParams } from './EventForm';
import { getEvent, type EventPerson } from './api';

/** A plan in no space, new or to change. The friends to invite come from the friends list. */
export default function PlanFormPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const [params] = useSearchParams();
  const { session, profile } = useAuth();
  const meId = session!.user.id;
  const mine = useFriends(meId);
  const existing = useAsyncData(() => (eventId ? getEvent(eventId) : Promise.resolve(null)), [eventId], 'Could not load this plan.');

  if (eventId ? existing.loading : mine.loading) return <Spinner label="Loading the plan" />;
  if (eventId && !existing.data) return <EmptyState title="Plan not found" body={existing.error ?? 'It may have been deleted, or you are not on it.'} />;

  // The official account is everyone's friend and never comes.
  const friends = mine.friends.filter((f) => !f.pinned);
  if (!eventId && friends.length === 0) {
    return (
      <EmptyState
        title={mine.error ? 'Something went wrong' : 'Nobody to plan with yet'}
        body={mine.error ?? 'Add a friend first, then make a plan together.'}
        action={<Link to="/friends" className={buttonClassName()}>Friends</Link>}
      />
    );
  }

  const invited = invitedFromParams(params, friends.map((f) => f.id));
  const people: EventPerson[] = [
    { userId: meId, profile: { username: profile?.username ?? 'you', school: profile?.school ?? null } },
    ...friends.map((f) => ({ userId: f.id, profile: f })),
  ];
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-5 px-4 pt-2">
      <BackButton to={eventId ? `/plans/${eventId}` : '/compare'} />
      <EventForm
        key={eventId ?? 'new'}
        space={null}
        people={people}
        meId={meId}
        initial={existing.data ? draftFromEvent(existing.data) : draftFromParams(params)}
        event={existing.data ?? null}
        invited={eventId ? null : [meId, ...(invited ?? [])]}
      />
    </main>
  );
}

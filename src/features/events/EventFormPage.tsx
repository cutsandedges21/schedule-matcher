// src/features/events/EventFormPage.tsx
import { useParams, useSearchParams } from 'react-router-dom';
import { useAsyncData } from '@/lib/useAsyncData';
import { Notice } from '@/components/Layout';
import Spinner from '@/components/Spinner';
import { useSpace } from '@/features/spaces/SpaceLayout';
import EventForm, { draftFromEvent, draftFromParams, invitedFromParams } from './EventForm';
import { getEvent } from './api';

/** A new event in a space, or one of its events to change. */
export default function EventFormPage() {
  const { space, members, me } = useSpace();
  const { eventId } = useParams<{ eventId: string }>();
  const [params] = useSearchParams();
  // Not remembered: the form is filled in once, so it has to start from what is saved now.
  const existing = useAsyncData(() => (eventId ? getEvent(eventId) : Promise.resolve(null)), [eventId], 'Could not load this event.');

  if (eventId && existing.loading) return <Spinner inline label="Loading the event" />;
  if (eventId && !existing.data) return <Notice tone="warning">{existing.error ?? 'That event no longer exists.'}</Notice>;

  const invited = eventId ? null : invitedFromParams(params, members.map((m) => m.userId));
  return (
    <EventForm
      key={eventId ?? 'new'}
      space={space}
      people={members}
      meId={me.userId}
      initial={existing.data ? draftFromEvent(existing.data) : draftFromParams(params)}
      event={existing.data ?? null}
      invited={invited && [me.userId, ...invited]}
    />
  );
}

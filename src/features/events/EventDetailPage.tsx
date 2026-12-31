// src/features/events/EventDetailPage.tsx
import { useParams } from 'react-router-dom';
import { useAsyncData } from '@/lib/useAsyncData';
import { useSpace } from '@/features/spaces/SpaceLayout';
import EventDetail from './EventDetail';
import { getEvent } from './api';

/** An event, inside its space. */
export default function EventDetailPage() {
  const { eventId = '' } = useParams<{ eventId: string }>();
  const { space, members, me } = useSpace();
  const event = useAsyncData(() => getEvent(eventId), [eventId], 'Could not load this event.', `events:one:${eventId}`);
  return <EventDetail event={event} spaceId={space.id} people={members} meId={me.userId} role={me.role} />;
}

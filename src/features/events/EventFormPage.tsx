// src/features/events/EventFormPage.tsx
import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAsyncData } from '@/lib/useAsyncData';
import { useBusyAction } from '@/lib/useBusyAction';
import { messageOf } from '@/lib/supabaseErrors';
import {
  draftToInstants,
  EVENT_DESCRIPTION_MAX,
  EVENT_LOCATION_MAX,
  EVENT_TITLE_MAX,
  validateEventDraft,
  type EventDraft,
  type EventDraftErrors,
  type SpaceEvent,
} from '@/domain/events';
import { joinNames } from '@/domain/plan';
import { addDays, epochToZoned, parseTimeInput, toTimeInput, todayIn, type DateKey } from '@/domain/zonedTime';
import Button from '@/components/Button';
import { CheckboxField, TextAreaField, TextField } from '@/components/Field';
import { Notice, PageHeader } from '@/components/Layout';
import MoreOptions from '@/components/MoreOptions';
import PeoplePicker from '@/components/PeoplePicker';
import Spinner from '@/components/Spinner';
import { useToast } from '@/components/Toast';
import ZoneNote from '@/components/ZoneNote';
import { useSpace } from '@/features/spaces/SpaceLayout';
import { createEvent, getEvent, updateEvent } from './api';
import { useConflicts } from './useConflicts';

function draftFromEvent(event: SpaceEvent): EventDraft {
  const start = epochToZoned(event.startsAt, event.timezone);
  const end = epochToZoned(event.endsAt, event.timezone);
  return {
    title: event.title,
    description: event.description ?? '',
    location: event.location ?? '',
    meetingUrl: event.meetingUrl ?? '',
    date: start.date,
    startMinute: start.minute,
    endMinute: end.minute,
    timezone: event.timezone,
    repeatWeekly: event.repeatWeeklyUntil !== null,
    repeatUntil: event.repeatWeeklyUntil ?? addDays(start.date, 28),
  };
}

/**
 * Find a time and the poll scheduler hand over `start`/`end` (epoch ms) and a
 * `title`, so a picked slot arrives already filled in — the student never
 * types the same thing twice. "Plan this" on a compare also hands over
 * `invite`, the friends it compared: see invitedFromParams.
 */
function draftFromParams(params: URLSearchParams, zone: string): EventDraft {
  const startParam = Number(params.get('start'));
  const endParam = Number(params.get('end'));
  const now = Date.now();
  let date: DateKey = todayIn(zone, now);
  let startMinute = Math.min(23 * 60, (Math.floor(epochToZoned(now, zone).minute / 60) + 1) * 60);
  let endMinute = Math.min(1439, startMinute + 60);

  if (startParam > 0 && endParam > startParam) {
    const start = epochToZoned(startParam, zone);
    const end = epochToZoned(endParam, zone);
    date = start.date;
    startMinute = start.minute;
    endMinute = end.minute;
  }

  return {
    title: params.get('title') ?? '',
    description: '',
    location: '',
    meetingUrl: '',
    date,
    startMinute,
    endMinute,
    timezone: zone,
    repeatWeekly: false,
    repeatUntil: addDays(date, 28),
  };
}

/** Null means everyone. Ids of people who are not in this space are dropped. */
function invitedFromParams(params: URLSearchParams, memberIds: readonly string[]): string[] | null {
  const wanted = (params.get('invite') ?? '').split(',').filter((id) => memberIds.includes(id));
  return wanted.length > 0 ? wanted : null;
}

export default function EventFormPage() {
  const { space, members, me } = useSpace();
  const { eventId } = useParams<{ eventId: string }>();
  const [params] = useSearchParams();
  // Not remembered: the form is filled in once, so it has to start from what is saved now.
  const existing = useAsyncData(() => (eventId ? getEvent(eventId) : Promise.resolve(null)), [eventId], 'Could not load this event.');

  if (eventId && existing.loading) return <Spinner inline label="Loading the event" />;
  if (eventId && !existing.data) return <Notice tone="warning">{existing.error ?? 'That event no longer exists.'}</Notice>;

  const initial = existing.data ? draftFromEvent(existing.data) : draftFromParams(params, space.timezone);
  const invited = eventId ? null : invitedFromParams(params, members.map((m) => m.userId));
  return <EventForm key={eventId ?? 'new'} initial={initial} event={existing.data ?? null} invited={invited && [me.userId, ...invited]} />;
}

function EventForm({
  initial,
  event,
  invited,
}: {
  initial: EventDraft;
  event: SpaceEvent | null;
  invited: string[] | null;
}) {
  const { space, members, me } = useSpace();
  const navigate = useNavigate();
  const toast = useToast();
  const { busy, run } = useBusyAction();
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<EventDraftErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [inviteEveryone, setInviteEveryone] = useState(invited === null);
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(invited ?? members.map((m) => m.userId)));

  const set = (patch: Partial<EventDraft>) => setDraft((current) => ({ ...current, ...patch }));
  const labelOf = (id: string) => `@${members.find((m) => m.userId === id)?.profile.username ?? 'member'}`;

  const instants = useMemo(() => {
    try {
      if (draft.startMinute === draft.endMinute) return null;
      return draftToInstants(draft);
    } catch {
      return null;
    }
  }, [draft]);

  const invitedIds = event
    ? event.attendees.map((a) => a.userId)
    : inviteEveryone
      ? members.map((m) => m.userId)
      : [...chosen];
  const conflicts = useConflicts(
    space.id,
    members,
    me.userId,
    invitedIds,
    instants?.startsAt ?? null,
    instants?.endsAt ?? null,
    event?.id
  );

  function submit(e: FormEvent) {
    e.preventDefault();
    const found = validateEventDraft(draft, Date.now());
    setErrors(found);
    if (Object.keys(found).length > 0 || !instants) return;

    void run(async () => {
      setServerError(null);
      const input = {
        title: draft.title,
        startsAt: instants.startsAt,
        endsAt: instants.endsAt,
        timezone: draft.timezone,
        description: draft.description,
        location: draft.location,
        meetingUrl: draft.meetingUrl,
        repeatWeeklyUntil: draft.repeatWeekly ? draft.repeatUntil : null,
      };
      try {
        if (event) {
          await updateEvent(event.id, input);
          toast('Event updated. Attendees were told.');
          navigate(`/spaces/${space.id}/events/${event.id}`, { replace: true });
        } else {
          const id = await createEvent(space.id, input, inviteEveryone ? null : [...chosen]);
          toast('Event created. Everyone invited was notified.');
          navigate(`/spaces/${space.id}/events/${id}`, { replace: true });
        }
      } catch (caught) {
        setServerError(messageOf(caught, 'Could not save the event.'));
      }
    });
  }

  const people = members.map((m) => ({
    id: m.userId,
    username: m.profile.username,
    name: m.userId === me.userId ? 'You' : m.profile.username,
    locked: m.userId === me.userId,
  }));
  const everyoneIn = inviteEveryone || members.every((m) => chosen.has(m.userId) || m.userId === me.userId);

  function togglePerson(id: string) {
    const next = new Set(inviteEveryone ? members.map((m) => m.userId) : chosen);
    if (!next.delete(id)) next.add(id);
    setChosen(next);
    // Everybody ticked is the same as "everyone", which also covers whoever joins later.
    setInviteEveryone(members.every((m) => next.has(m.userId)));
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <PageHeader title={event ? 'Edit event' : 'New event'} />

      <TextField
        label="What is it?"
        placeholder="Study session"
        value={draft.title}
        maxLength={EVENT_TITLE_MAX}
        onChange={(e) => set({ title: e.target.value })}
        error={errors.title}
      />

      <TextField label="Date" type="date" value={draft.date} onChange={(e) => set({ date: e.target.value })} error={errors.date} />
      <div className="grid grid-cols-2 gap-2">
        <TextField
          label="Starts"
          type="time"
          value={toTimeInput(draft.startMinute)}
          onChange={(e) => {
            const minute = parseTimeInput(e.target.value);
            if (minute !== null) set({ startMinute: minute });
          }}
        />
        <TextField
          label="Ends"
          type="time"
          value={toTimeInput(draft.endMinute)}
          onChange={(e) => {
            const minute = parseTimeInput(e.target.value);
            if (minute !== null) set({ endMinute: minute });
          }}
          error={errors.endMinute}
        />
      </div>
      {draft.endMinute < draft.startMinute && <p className="-mt-3 text-sm text-muted">Ends the next day.</p>}
      <ZoneNote zone={draft.timezone} className="-mt-3" />

      {conflicts && (conflicts.busy.length > 0 || conflicts.unknown.length > 0) ? (
        <Notice tone={conflicts.busy.length > 0 ? 'warning' : 'info'}>
          {conflicts.busy.length > 0 && <p>Busy then: {joinNames(conflicts.busy.map(labelOf))}</p>}
          {conflicts.unknown.length > 0 && <p>No schedule to check: {joinNames(conflicts.unknown.map(labelOf))}</p>}
        </Notice>
      ) : conflicts ? (
        <Notice className="bg-free-dim text-free">Everyone is free then.</Notice>
      ) : null}

      <TextField
        label="Where"
        placeholder="Optional"
        value={draft.location}
        maxLength={EVENT_LOCATION_MAX}
        onChange={(e) => set({ location: e.target.value })}
        error={errors.location}
      />

      {!event && (
        <div>
          <p className="mb-2 text-sm text-muted">{everyoneIn ? `Inviting everyone in ${space.name}` : `Inviting ${chosen.size} of ${members.length}`}</p>
          <PeoplePicker
            label="Who is invited"
            people={people}
            picked={inviteEveryone ? new Set(members.map((m) => m.userId)) : chosen}
            onToggle={togglePerson}
          />
        </div>
      )}

      <MoreOptions
        summary="Link, notes, repeat weekly"
        open={Boolean(draft.meetingUrl || draft.description || draft.repeatWeekly || errors.meetingUrl || errors.description || errors.repeatUntil)}
      >
        <TextField
          label="Meeting link"
          type="url"
          inputMode="url"
          placeholder="https://"
          value={draft.meetingUrl}
          onChange={(e) => set({ meetingUrl: e.target.value })}
          error={errors.meetingUrl}
        />
        <TextAreaField
          label="Notes"
          value={draft.description}
          maxLength={EVENT_DESCRIPTION_MAX}
          onChange={(e) => set({ description: e.target.value })}
          error={errors.description}
        />
        <CheckboxField label="Repeats every week" checked={draft.repeatWeekly} onChange={(e) => set({ repeatWeekly: e.target.checked })} />
        {draft.repeatWeekly && (
          <TextField
            label="Last week it happens"
            type="date"
            value={draft.repeatUntil}
            onChange={(e) => set({ repeatUntil: e.target.value })}
            error={errors.repeatUntil}
          />
        )}
      </MoreOptions>

      {serverError && <Notice tone="error">{serverError}</Notice>}

      <div className="flex gap-2">
        <Button variant="ghost" onClick={() => navigate(-1)} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" className="flex-1" disabled={busy}>
          {busy ? 'Saving…' : event ? 'Save changes' : 'Create event'}
        </Button>
      </div>
    </form>
  );
}

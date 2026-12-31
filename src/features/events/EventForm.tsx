// src/features/events/EventForm.tsx
import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { nowMs } from '@/lib/pretend';
import { useBusyAction } from '@/lib/useBusyAction';
import { messageOf } from '@/lib/supabaseErrors';
import {
  draftToInstants,
  EVENT_DESCRIPTION_MAX,
  EVENT_LOCATION_MAX,
  EVENT_TITLE_MAX,
  eventPath,
  validateEventDraft,
  type EventDraft,
  type EventDraftErrors,
  type SpaceEvent,
} from '@/domain/events';
import { joinNames } from '@/domain/plan';
import { addDays, epochToZoned, parseTimeInput, TIME_ZONE, toTimeInput, todayIn, type DateKey } from '@/domain/zonedTime';
import Button from '@/components/Button';
import { CheckboxField, TextAreaField, TextField } from '@/components/Field';
import { Notice, PageHeader } from '@/components/Layout';
import MoreOptions from '@/components/MoreOptions';
import PeoplePicker from '@/components/PeoplePicker';
import { useToast } from '@/components/Toast';
import { createEvent, createPlan, updateEvent, type EventPerson } from './api';
import { useConflicts } from './useConflicts';

export function draftFromEvent(event: SpaceEvent): EventDraft {
  const start = epochToZoned(event.startsAt, TIME_ZONE);
  const end = epochToZoned(event.endsAt, TIME_ZONE);
  return {
    title: event.title,
    description: event.description ?? '',
    location: event.location ?? '',
    meetingUrl: event.meetingUrl ?? '',
    date: start.date,
    startMinute: start.minute,
    endMinute: end.minute,
    timezone: TIME_ZONE,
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
export function draftFromParams(params: URLSearchParams): EventDraft {
  const startParam = Number(params.get('start'));
  const endParam = Number(params.get('end'));
  const now = nowMs();
  let date: DateKey = todayIn(TIME_ZONE, now);
  let startMinute = Math.min(23 * 60, (Math.floor(epochToZoned(now, TIME_ZONE).minute / 60) + 1) * 60);
  let endMinute = Math.min(1439, startMinute + 60);

  if (startParam > 0 && endParam > startParam) {
    const start = epochToZoned(startParam, TIME_ZONE);
    const end = epochToZoned(endParam, TIME_ZONE);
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
    timezone: TIME_ZONE,
    repeatWeekly: false,
    repeatUntil: addDays(date, 28),
  };
}

/** Null when the address names nobody. Ids of people who cannot be invited here are dropped. */
export function invitedFromParams(params: URLSearchParams, memberIds: readonly string[]): string[] | null {
  const wanted = (params.get('invite') ?? '').split(',').filter((id) => memberIds.includes(id));
  return wanted.length > 0 ? wanted : null;
}

/** One form for an event in a space and for a plan in none. Only who can be invited, and what it is called, differ. */
export default function EventForm({
  space,
  people: members,
  meId,
  initial,
  event,
  invited,
}: {
  space: { id: string; name: string } | null;
  /** Everyone who can be on it, the student included. */
  people: readonly EventPerson[];
  meId: string;
  initial: EventDraft;
  /** Null for a new one. */
  event: SpaceEvent | null;
  /** Null is everyone in the space. */
  invited: string[] | null;
}) {
  const noun = space ? 'event' : 'plan';
  const navigate = useNavigate();
  const toast = useToast();
  const { busy, run } = useBusyAction();
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<EventDraftErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [inviteEveryone, setInviteEveryone] = useState(invited === null);
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(invited ?? members.map((m) => m.userId)));
  /** Somebody with many friends sees the ones the plan is with first. */
  const [all, setAll] = useState(space !== null || !invited);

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
    space?.id ?? null,
    members,
    meId,
    invitedIds,
    instants?.startsAt ?? null,
    instants?.endsAt ?? null,
    event?.id
  );

  function submit(e: FormEvent) {
    e.preventDefault();
    const found = validateEventDraft(draft, nowMs());
    setErrors(found);
    if (Object.keys(found).length > 0 || !instants) return;
    const friendIds = [...chosen].filter((id) => id !== meId);
    if (!event && !space && friendIds.length === 0) return setServerError('Pick at least one friend for this plan.');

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
          toast(space ? 'Event updated. Attendees were told.' : 'Plan updated. Everyone on it was told.');
          navigate(eventPath(event), { replace: true });
        } else if (space) {
          const id = await createEvent(space.id, input, inviteEveryone ? null : [...chosen]);
          toast('Event created. Everyone invited was notified.');
          navigate(eventPath({ id, spaceId: space.id }), { replace: true });
        } else {
          const id = await createPlan(input, friendIds);
          toast('Plan made. Everyone invited was notified.');
          navigate(eventPath({ id, spaceId: null }), { replace: true });
        }
      } catch (caught) {
        setServerError(messageOf(caught, `Could not save the ${noun}.`));
      }
    });
  }

  const shown = all ? members : members.filter((m) => m.userId === meId || invited?.includes(m.userId));
  const people = shown.map((m) => ({
    id: m.userId,
    username: m.profile.username,
    name: m.userId === meId ? 'You' : m.profile.username,
    locked: m.userId === meId,
  }));
  const everyoneIn = inviteEveryone || members.every((m) => chosen.has(m.userId) || m.userId === meId);

  function togglePerson(id: string) {
    const next = new Set(inviteEveryone ? members.map((m) => m.userId) : chosen);
    if (!next.delete(id)) next.add(id);
    setChosen(next);
    // Everybody ticked is the same as "everyone", which also covers whoever joins later.
    setInviteEveryone(members.every((m) => next.has(m.userId)));
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <PageHeader title={`${event ? 'Edit' : 'New'} ${noun}`} />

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
        <div data-tour="event-people">
          <p className="mb-2 text-sm text-muted">{!space ? 'Who’s coming' : everyoneIn ? `Inviting everyone in ${space.name}` : `Inviting ${chosen.size} of ${members.length}`}</p>
          <PeoplePicker
            label="Who is invited"
            people={people}
            picked={inviteEveryone ? new Set(members.map((m) => m.userId)) : chosen}
            onToggle={togglePerson}
          />
          {shown.length < members.length && (
            <Button variant="ghost" size="sm" onClick={() => setAll(true)} className="mt-2">
              Invite more friends
            </Button>
          )}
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
          {busy ? 'Saving…' : event ? 'Save changes' : `Create ${noun}`}
        </Button>
      </div>
    </form>
  );
}

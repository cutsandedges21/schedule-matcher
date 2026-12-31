// src/features/events/EventDetail.tsx
import { Link, useNavigate } from 'react-router-dom';
import { nowMs } from '@/lib/pretend';
import { useAsyncData, type AsyncData } from '@/lib/useAsyncData';
import { useBusyAction } from '@/lib/useBusyAction';
import { messageOf } from '@/lib/supabaseErrors';
import {
  attendanceSummary,
  canManageEvent,
  eventPath,
  expandOccurrences,
  RESPONSE_LABELS,
  responseOf,
  type AttendeeResponse,
  type SpaceEvent,
} from '@/domain/events';
import type { SpaceRole } from '@/domain/spaces';
import { joinNames } from '@/domain/plan';
import { TIME_ZONE, epochToZoned, formatDateKey, formatSpanIn } from '@/domain/zonedTime';
import Avatar from '@/components/Avatar';
import Button, { buttonClassName } from '@/components/Button';
import Icon from '@/components/Icon';
import { Badge, Notice, Section, rowClassName } from '@/components/Layout';
import SegmentedControl from '@/components/SegmentedControl';
import Spinner from '@/components/Spinner';
import { useConfirm } from '@/components/ConfirmDialog';
import { useToast } from '@/components/Toast';
import { spaceColor } from '@/features/spaces/spaceColor';
import WhereToMeet from '@/features/sponsors/WhereToMeet';
import { listSpaceTasks } from '@/features/tasks/api';
import { deleteEvent, respondToEvent, updateEvent, type EventPerson } from './api';
import { useConflicts } from './useConflicts';

const ANSWERS: { value: Exclude<AttendeeResponse, 'pending'>; label: string }[] = [
  { value: 'going', label: 'Going' },
  { value: 'maybe', label: 'Maybe' },
  { value: 'declined', label: "Can't go" },
];

/** The occurrence a student cares about: the next one, or the last one once the series is over. */
function focusOccurrence(event: SpaceEvent, nowMs: number): { start: number; end: number } {
  if (!event.repeatWeeklyUntil) return { start: event.startsAt, end: event.endsAt };
  const upcoming = expandOccurrences(event, nowMs, nowMs + 400 * 86_400_000);
  return upcoming[0] ?? { start: event.startsAt, end: event.endsAt };
}

/** One event of a space, or one plan in no space: when, who, and what you say to it. */
export default function EventDetail({
  event,
  spaceId,
  people,
  meId,
  role,
}: {
  event: AsyncData<SpaceEvent | null>;
  /** Null for a plan in no space, which has no tasks, polls or managers either. */
  spaceId: string | null;
  people: readonly EventPerson[];
  meId: string;
  role: SpaceRole | null;
}) {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();
  const { busy, run } = useBusyAction();
  const tasks = useAsyncData(
    () => (spaceId ? listSpaceTasks(spaceId) : Promise.resolve([])),
    [spaceId],
    'Could not load related tasks.',
    spaceId ? `tasks:${spaceId}` : undefined
  );
  const noun = spaceId ? 'event' : 'plan';
  const calendar = spaceId ? `/spaces/${spaceId}/calendar` : '/calendar';

  const data = event.data;
  const now = nowMs();
  const occurrence = data ? focusOccurrence(data, now) : null;
  const attendeeIds = data ? data.attendees.map((a) => a.userId) : [];
  const conflicts = useConflicts(
    spaceId,
    people,
    meId,
    attendeeIds,
    occurrence && data?.status === 'confirmed' && occurrence.end > now ? occurrence.start : null,
    occurrence?.end ?? null,
    data?.id
  );

  if (event.loading && !data) return <Spinner inline label={`Loading the ${noun}`} />;
  if (!data) {
    return (
      <Notice tone="warning">
        {event.error ?? `This ${noun} was deleted.`}{' '}
        <Link to={calendar} className="font-semibold underline">
          Back to the calendar
        </Link>
      </Notice>
    );
  }

  const labelOf = (id: string) => `@${people.find((m) => m.userId === id)?.profile.username ?? 'former member'}`;
  const myResponse = responseOf(data, meId);
  const summary = attendanceSummary(data.attendees);
  const canManage = canManageEvent(data, meId, role);
  const cancelled = data.status === 'cancelled';
  const related = (tasks.data ?? []).filter((t) => t.eventId === data.id);
  const firstDay = epochToZoned(data.startsAt, TIME_ZONE);

  function answer(response: Exclude<AttendeeResponse, 'pending'>) {
    if (!data || response === myResponse) return;
    const previous = data.attendees;
    // Optimistic: the answer shows at once and is put back if the save fails.
    event.setData({
      ...data,
      attendees: data.attendees.some((a) => a.userId === meId)
        ? data.attendees.map((a) => (a.userId === meId ? { ...a, response } : a))
        : [...data.attendees, { userId: meId, response, respondedAt: new Date().toISOString() }],
    });
    void respondToEvent(data.id, meId, response).then(
      () => toast(`Answer saved: ${RESPONSE_LABELS[response]}.`),
      (caught) => {
        event.setData({ ...data, attendees: previous });
        toast(messageOf(caught, 'Could not save your answer.'), 'error');
      }
    );
  }

  async function setCancelled(next: boolean) {
    if (!data) return;
    const ok = await confirm(
      next
        ? { title: `Cancel this ${noun}?`, body: 'Everyone invited is told. You can restore it later.', confirmLabel: `Cancel ${noun}`, destructive: true }
        : { title: `Restore this ${noun}?`, body: 'Everyone invited is told it is back on.', confirmLabel: 'Restore' }
    );
    if (!ok) return;
    void run(async () => {
      try {
        await updateEvent(data.id, { status: next ? 'cancelled' : 'confirmed' });
        await event.reload();
        toast(`${spaceId ? 'Event' : 'Plan'} ${next ? 'cancelled' : 'restored'}.`);
      } catch (caught) {
        toast(messageOf(caught, 'That did not go through.'), 'error');
      }
    });
  }

  async function remove() {
    if (!data) return;
    const ok = await confirm({
      title: `Delete this ${noun}?`,
      body: 'It disappears from the calendar for everyone. Cancelling keeps a record instead.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    void run(async () => {
      try {
        await deleteEvent(data.id);
        toast(`${spaceId ? 'Event' : 'Plan'} deleted.`, 'info');
        navigate(calendar, { replace: true });
      } catch (caught) {
        toast(messageOf(caught, `Could not delete the ${noun}.`), 'error');
      }
    });
  }

  const palette = spaceColor(spaceId ?? data.id);

  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-2 lg:items-start lg:gap-10">
      <div className="flex flex-col gap-6">
        <header className={`rounded-3xl p-6 ${cancelled ? 'bg-surface text-muted' : `${palette.block} ${palette.text}`}`}>
          {occurrence && (
            <p className="text-lg">
              {formatDateKey(epochToZoned(occurrence.start, TIME_ZONE).date, 'long')}
              <br />
              <span className="font-medium tabular-nums">{formatSpanIn(occurrence.start, occurrence.end, TIME_ZONE)}</span>
            </p>
          )}
          <h1 className={`mt-10 break-words text-title font-medium ${cancelled ? 'line-through' : ''}`}>{data.title}</h1>
          {data.location && <p className="mt-2 text-lg">{data.location}</p>}
          {data.repeatWeeklyUntil && (
            <p className="mt-1 text-base">
              Every {formatDateKey(firstDay.date, 'weekday')} until {formatDateKey(data.repeatWeeklyUntil)}
            </p>
          )}
          {cancelled && (
            <p className="mt-3">
              <Badge tone="red">Cancelled</Badge>
            </p>
          )}
        </header>

        {!cancelled && (
          <Section tour="answer" title={myResponse === 'pending' || myResponse === null ? 'Are you coming?' : 'You said'}>
            <SegmentedControl
              label="Your answer"
              options={ANSWERS}
              value={(myResponse === 'pending' || myResponse === null ? '' : myResponse) as Exclude<AttendeeResponse, 'pending'>}
              onChange={answer}
            />
          </Section>
        )}

        {!cancelled && conflicts && conflicts.busy.length > 0 && (
          <Notice tone="warning">
            {conflicts.busy.includes(meId) ? 'This overlaps something on your schedule. ' : ''}
            Busy then: {joinNames(conflicts.busy.map(labelOf))}
          </Notice>
        )}

        {(data.meetingUrl || data.description) && (
          <div className="flex flex-col items-start gap-3 rounded-2xl bg-surface p-5">
            {data.description && <p className="whitespace-pre-line text-base">{data.description}</p>}
            {data.meetingUrl && (
              <a href={data.meetingUrl} target="_blank" rel="noopener noreferrer" className={buttonClassName('secondary', 'gap-1.5', 'sm')}>
                Open meeting link
                <Icon name="external" className="h-4 w-4" />
              </a>
            )}
          </div>
        )}

        {!cancelled && occurrence && occurrence.end > now && <WhereToMeet group={people.map((m) => m.profile.school)} />}
      </div>

      <div className="flex flex-col gap-6">
        <Section tour="going" title={summary.going === 0 ? 'Nobody’s in yet' : `${summary.going} going`}>
          <ul className="flex flex-col gap-1 rounded-2xl bg-surface p-3">
            {data.attendees.map((attendee) => (
              <li key={attendee.userId} className="flex min-h-[52px] items-center gap-3 px-2">
                <Avatar username={labelOf(attendee.userId).slice(1)} />
                <span className="min-w-0 flex-1 truncate text-base">{attendee.userId === meId ? 'You' : labelOf(attendee.userId)}</span>
                <span className={`shrink-0 text-base ${attendee.response === 'going' ? 'text-mint' : 'text-muted'}`}>
                  {RESPONSE_LABELS[attendee.response]}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-muted">
            {data.organizerId && `Planned by ${data.organizerId === meId ? 'you' : labelOf(data.organizerId)}. `}
            {spaceId && data.pollId && (
              <Link to={`/spaces/${spaceId}/polls/${data.pollId}`} className="underline underline-offset-4">
                Picked in a poll
              </Link>
            )}
          </p>
        </Section>

        {related.length > 0 && (
          <Section title="Tasks for this">
            <ul className="flex flex-col gap-2">
              {related.map((task) => (
                <li key={task.id}>
                  <Link to={`/spaces/${spaceId}/tasks?task=${task.id}`} className={rowClassName}>
                    <span className={`min-w-0 flex-1 truncate text-base ${task.status === 'done' ? 'text-muted line-through' : 'font-medium'}`}>
                      {task.title}
                    </span>
                    <Icon name="chevron-right" className="h-5 w-5 shrink-0 text-faint" />
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        )}

        <div data-tour="change-event" className="flex flex-wrap gap-2">
          {spaceId && (
            <Link to={`/spaces/${spaceId}/tasks?new=1&event=${data.id}`} className={buttonClassName('secondary', undefined, 'sm')}>
              Add a task
            </Link>
          )}
          {canManage && (
            <>
              <Link to={`${eventPath(data)}/edit`} className={buttonClassName('secondary', undefined, 'sm')}>
                Edit
              </Link>
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => void setCancelled(!cancelled)}>
                {cancelled ? 'Restore' : `Cancel ${noun}`}
              </Button>
              <Button size="sm" variant="ghost" className="text-coral" disabled={busy} onClick={() => void remove()}>
                Delete
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

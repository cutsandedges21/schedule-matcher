// src/features/polls/PollDetailPage.tsx
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { nowMs } from '@/lib/pretend';
import { useAsyncData } from '@/lib/useAsyncData';
import { useBusyAction } from '@/lib/useBusyAction';
import { messageOf } from '@/lib/supabaseErrors';
import {
  canManagePoll,
  eventTitleFromQuestion,
  participationLabel,
  pollIsOpen,
  pollOutcome,
  voteProblem,
  type Poll,
  type PollOption,
} from '@/domain/polls';
import { joinNames } from '@/domain/plan';
import { formatInstantIn, TIME_ZONE } from '@/domain/zonedTime';
import Avatar from '@/components/Avatar';
import Button from '@/components/Button';
import Icon from '@/components/Icon';
import { Notice, rowClassName } from '@/components/Layout';
import Spinner from '@/components/Spinner';
import TwoLines from '@/components/TwoLines';
import { useConfirm } from '@/components/ConfirmDialog';
import { useToast } from '@/components/Toast';
import { useSpace } from '@/features/spaces/SpaceLayout';
import { castVote, closePoll, deletePoll, getPoll, getPollResults, schedulePollOption } from './api';

const HIDDEN_RESULTS: Record<Poll['resultsVisibility'], string> = {
  always: '',
  after_vote: 'Results appear once you vote.',
  after_close: 'Results appear when the poll closes.',
};

export default function PollDetailPage() {
  const { pollId = '' } = useParams<{ pollId: string }>();
  const { space, members, me } = useSpace();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();
  const { busy, run } = useBusyAction();
  const poll = useAsyncData(() => getPoll(pollId), [pollId], 'Could not load this poll.', `polls:one:${pollId}`);
  const results = useAsyncData(() => getPollResults(pollId), [pollId], 'Could not load the results.', `polls:results:${pollId}`);
  const [selection, setSelection] = useState<string[]>([]);
  const [voteError, setVoteError] = useState<string | null>(null);

  // Start from the vote already cast, so changing it is an edit, not a redo.
  const myVotes = results.data?.myVotes.join(',');
  useEffect(() => {
    if (myVotes !== undefined) setSelection(myVotes ? myVotes.split(',') : []);
  }, [myVotes]);

  if (poll.loading && !poll.data) return <Spinner inline label="Loading the poll" />;
  const data = poll.data;
  if (!data) return <Notice tone="warning">{poll.error ?? 'This poll was deleted.'}</Notice>;

  const now = nowMs();
  const open = pollIsOpen(data, now);
  const res = results.data;
  const outcome = res ? pollOutcome(res) : { kind: 'hidden' as const };
  const manage = canManagePoll(data, me.userId, me.role);
  const labelOf = (id: string) =>
    id === me.userId ? 'You' : `@${members.find((m) => m.userId === id)?.profile.username ?? 'former member'}`;
  const usernameOf = (id: string) => members.find((m) => m.userId === id)?.profile.username ?? '?';
  const optionLabel = (id: string) => data.options.find((o) => o.id === id)?.label ?? 'an option';
  /** Tapping an option is the vote. Tapping it again takes it back. */
  function choose(id: string) {
    if (!data) return;
    const next = selection.includes(id)
      ? selection.filter((x) => x !== id)
      : data.allowMultiple
        ? [...selection, id]
        : [id];
    const problem = voteProblem(data, next);
    if (problem) return setVoteError(problem);

    const before = selection;
    void run(async () => {
      setVoteError(null);
      setSelection(next);
      try {
        await castVote(data.id, next);
        await results.reload();
      } catch (caught) {
        setSelection(before);
        setVoteError(messageOf(caught, 'Could not record your vote.'));
      }
    });
  }

  async function close() {
    if (!data || !(await confirm({ title: 'Close this poll?', body: 'Nobody can vote after this. Everyone who voted gets the result.', confirmLabel: 'Close poll' }))) return;
    void run(async () => {
      try {
        await closePoll(data.id);
        await Promise.all([poll.reload(), results.reload()]);
        toast('Poll closed.');
      } catch (caught) {
        toast(messageOf(caught, 'Could not close the poll.'), 'error');
      }
    });
  }

  async function schedule(option: PollOption) {
    if (!data) return;
    const ok = await confirm({
      title: `Schedule ${option.label}?`,
      body: 'This creates the event for everyone in the space, marks people who voted for this time as going, and closes the poll.',
      confirmLabel: 'Schedule it',
    });
    if (!ok) return;
    void run(async () => {
      try {
        const eventId = await schedulePollOption(data.id, option.id, { title: eventTitleFromQuestion(data.question), location: '' });
        toast('Scheduled. Everyone was invited.');
        navigate(`/spaces/${space.id}/events/${eventId}`);
      } catch (caught) {
        toast(messageOf(caught, 'Could not schedule that time.'), 'error');
      }
    });
  }

  async function remove() {
    if (!data || !(await confirm({ title: 'Delete this poll?', body: 'Its votes are deleted too.', confirmLabel: 'Delete', destructive: true }))) return;
    void run(async () => {
      try {
        await deletePoll(data.id);
        toast('Poll deleted.', 'info');
        navigate(`/spaces/${space.id}/polls`, { replace: true });
      } catch (caught) {
        toast(messageOf(caught, 'Could not delete the poll.'), 'error');
      }
    });
  }

  const canSchedule = manage && data.kind === 'schedule' && !data.eventId;
  const voters = res?.voterCount ?? 0;
  const voted = (res?.myVotes.length ?? 0) > 0;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <header>
        <h1 className="break-words text-title font-medium">{data.question}</h1>
        {data.description && <p className="mt-2 whitespace-pre-line text-base">{data.description}</p>}
        <p className="mt-2 text-base text-muted">
          {open ? (data.allowMultiple ? 'Pick all that work.' : 'Pick one.') : 'Closed.'}
          {data.anonymous && ' Nobody sees who picked what.'}
          {open && data.deadline !== null && ` Closes ${formatInstantIn(data.deadline, TIME_ZONE)}.`}
        </p>
      </header>

      {data.eventId && (
        <Link to={`/spaces/${space.id}/events/${data.eventId}`} className={rowClassName}>
          <TwoLines title="It’s planned" detail="See the event" />
          <Icon name="chevron-right" className="h-5 w-5 shrink-0 text-faint" />
        </Link>
      )}

      {!open && res?.visible && (
        <Notice tone={outcome.kind === 'tie' ? 'warning' : 'info'} className="text-base">
          {outcome.kind === 'winner' && (
            <span className="text-ink">
              {optionLabel(outcome.optionId)} won with {outcome.votes} {outcome.votes === 1 ? 'vote' : 'votes'}.
            </span>
          )}
          {outcome.kind === 'no_votes' && 'Nobody voted.'}
          {outcome.kind === 'tie' && (
            <>
              A tie between {joinNames(outcome.optionIds.map(optionLabel))}, {outcome.votes} each.{' '}
              <Link
                to={`/spaces/${space.id}/polls/new?runoff=${data.id}&keep=${outcome.optionIds.join(',')}`}
                className="font-semibold underline underline-offset-4"
              >
                Run a quick runoff
              </Link>
            </>
          )}
        </Notice>
      )}

      <div data-tour="poll-options">
        <ul className="flex flex-col gap-2">
          {data.options.map((option) => {
            const result = res?.options.find((o) => o.id === option.id);
            const chosen = selection.includes(option.id);
            const votes = result?.votes ?? null;
            const share = votes === null || voters === 0 ? 0 : votes / voters;
            const winner = outcome.kind === 'winner' && outcome.optionId === option.id;
            const faces = (result?.voters ?? []).slice(0, 4);
            const body = (
              <>
                {/* The bar is the row itself filling up. */}
                <span
                  aria-hidden
                  className={`absolute inset-y-0 left-0 transition-[width] duration-300 ease-out ${winner && !open ? 'bg-mint/40' : 'bg-high'}`}
                  style={{ width: `${share * 100}%` }}
                />
                <span className="relative min-w-0 flex-1 text-lg font-medium leading-tight">{option.label}</span>
                {faces.length > 0 && (
                  <span className="relative flex shrink-0 -space-x-2">
                    {faces.map((id) => (
                      <span key={id} className="rounded-full ring-2 ring-surface">
                        <Avatar username={usernameOf(id)} size="sm" />
                      </span>
                    ))}
                  </span>
                )}
                {votes !== null && <span className="relative w-5 shrink-0 text-right text-lg tabular-nums">{votes}</span>}
              </>
            );
            const className = `relative flex min-h-[68px] w-full items-center gap-3 overflow-hidden rounded-xl bg-surface px-5 py-3 text-left ${
              chosen ? 'ring-[3px] ring-inset ring-ink' : ''
            }`;
            return (
              <li key={option.id}>
                {open ? (
                  <button type="button" aria-pressed={chosen} onClick={() => choose(option.id)} className={className}>
                    {body}
                  </button>
                ) : (
                  <div className={className}>{body}</div>
                )}
                {result?.voters && result.voters.length > 0 && <span className="sr-only">{joinNames(result.voters.map(labelOf))}</span>}
                {canSchedule && option.startsAt !== null && (
                  <Button
                    size="sm"
                    variant={winner ? 'primary' : 'ghost'}
                    className="mt-1"
                    disabled={busy}
                    onClick={() => void schedule(option)}
                  >
                    Plan this one
                  </Button>
                )}
              </li>
            );
          })}
        </ul>

        <p className="mt-3 text-sm text-muted">
          {res ? `${participationLabel(res.voterCount, members.length)}.` : ''}
          {res && !res.visible && ` ${HIDDEN_RESULTS[data.resultsVisibility]}`}
          {open && voted && ' Tap your pick again to take it back.'}
        </p>
        {voteError && <Notice tone="error" className="mt-2">{voteError}</Notice>}
      </div>

      {manage && (
        <div className="flex gap-2">
          {open && (
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => void close()}>
              Close poll
            </Button>
          )}
          <Button size="sm" variant="ghost" className="text-coral" disabled={busy} onClick={() => void remove()}>
            Delete
          </Button>
        </div>
      )}
    </div>
  );
}

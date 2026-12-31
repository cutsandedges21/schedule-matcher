// src/features/polls/PollsPage.tsx
import { Link } from 'react-router-dom';
import { nowMs } from '@/lib/pretend';
import { useAsyncData } from '@/lib/useAsyncData';
import { pollIsOpen, type Poll } from '@/domain/polls';
import { formatInstantIn, TIME_ZONE } from '@/domain/zonedTime';
import { buttonClassName } from '@/components/Button';
import Icon from '@/components/Icon';
import { Badge, InlineEmpty, Notice, Section, rowClassName } from '@/components/Layout';
import Spinner from '@/components/Spinner';
import { useSpace } from '@/features/spaces/SpaceLayout';
import { listPolls, myVotedPollIds } from './api';

export default function PollsPage() {
  const { space } = useSpace();
  const polls = useAsyncData(() => listPolls(space.id), [space.id], 'Could not load the polls.', `polls:${space.id}`);
  const voted = useAsyncData(myVotedPollIds, [], 'Could not load your votes.', 'polls:voted');
  const now = nowMs();

  if (polls.loading && !polls.data) return <Spinner inline label="Loading polls" />;

  const all = polls.data ?? [];
  const open = all.filter((p) => pollIsOpen(p, now));
  const closed = all.filter((p) => !pollIsOpen(p, now));

  const card = (poll: Poll) => {
    const isOpen = pollIsOpen(poll, now);
    const hasVoted = voted.data?.has(poll.id) ?? false;
    return (
      <li key={poll.id}>
        <Link to={`/spaces/${space.id}/polls/${poll.id}`} className={rowClassName}>
          <span className="min-w-0 flex-1">
            <span className={`block text-lg font-medium leading-snug ${isOpen ? '' : 'text-muted'}`}>{poll.question}</span>
            <span className="block text-sm text-muted">
              {poll.eventId
                ? 'Planned'
                : isOpen && poll.deadline !== null
                  ? `Closes ${formatInstantIn(poll.deadline, TIME_ZONE)}`
                  : `${poll.options.length} options`}
            </span>
          </span>
          {isOpen && (hasVoted ? <Badge>Voted</Badge> : <Badge tone="blue">Vote</Badge>)}
        </Link>
      </li>
    );
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <Link to={`/spaces/${space.id}/polls/new`} className={buttonClassName('primary', 'gap-1.5')}>
        <Icon name="plus" className="h-5 w-5" /> New poll
      </Link>

      {polls.error && <Notice tone="warning">{polls.error}</Notice>}

      {open.length > 0 ? (
        <ul data-tour="polls" className="flex flex-col gap-2">{open.map(card)}</ul>
      ) : (
        <InlineEmpty>Nothing to vote on. Ask the group something.</InlineEmpty>
      )}

      {closed.length > 0 && (
        <Section title="Closed">
          <ul className="flex flex-col gap-2">{closed.map(card)}</ul>
        </Section>
      )}
    </div>
  );
}

// src/features/spaces/SpaceOverviewPage.tsx
import { Link } from 'react-router-dom';
import Spinner from '@/components/Spinner';
import { useAsyncData } from '@/lib/useAsyncData';
import { useNow } from '@/lib/useNow';
import { canInSpace, SHARE_LEVELS } from '@/domain/spaces';
import { occurrencesInRange, responseOf } from '@/domain/events';
import { pollIsOpen } from '@/domain/polls';
import { filterTasks } from '@/domain/tasks';
import { epochToZoned, formatDateKey, formatTimeIn, TIME_ZONE } from '@/domain/zonedTime';
import { buttonClassName } from '@/components/Button';
import DateChip from '@/components/DateChip';
import { Badge, MoreLink, Notice, Section, rowClassName } from '@/components/Layout';
import Tile from '@/components/Tile';
import TwoLines from '@/components/TwoLines';
import { listSpaceEvents } from '@/features/events/api';
import { listPolls, myVotedPollIds } from '@/features/polls/api';
import { listResources } from '@/features/resources/api';
import { listSpaceTasks } from '@/features/tasks/api';
import ActivityList from './ActivityList';
import ShareAsk from './ShareAsk';
import { useSpace } from './SpaceLayout';
import { listActivity } from './api';

const DAY = 86_400_000;

/**
 * The front page of a space: one big thing to do, then a tile per section with
 * what is waiting in it. Every section is on screen, so none can be missed.
 */
export default function SpaceOverviewPage() {
  const { space, members, me } = useSpace();
  const now = useNow();
  const base = `/spaces/${space.id}`;
  const events = useAsyncData(
    () => listSpaceEvents(space.id, new Date(now).toISOString(), new Date(now + 30 * DAY).toISOString()),
    [space.id],
    'Could not load upcoming events.',
    `events:${space.id}:next`
  );
  const polls = useAsyncData(() => listPolls(space.id), [space.id], 'Could not load polls.', `polls:${space.id}`);
  const voted = useAsyncData(myVotedPollIds, [], 'Could not load your votes.', 'polls:voted');
  const tasks = useAsyncData(() => listSpaceTasks(space.id), [space.id], 'Could not load tasks.', `tasks:${space.id}`);
  const links = useAsyncData(() => listResources(space.id), [space.id], 'Could not load links.', `links:${space.id}`);
  const activity = useAsyncData(() => listActivity([space.id], 5), [space.id], 'Could not load recent activity.', `activity:${space.id}`);
  const canInvite = canInSpace({ role: me.role, membersCanInvite: space.membersCanInvite }, 'invite');

  const upcoming = occurrencesInRange(events.data ?? [], now, now + 30 * DAY).filter((o) => o.event.status === 'confirmed');
  const next = upcoming[0];
  const openPolls = (polls.data ?? []).filter((p) => pollIsOpen(p, now));
  const toVote = openPolls.filter((p) => !(voted.data?.has(p.id) ?? true)).length;
  const open = filterTasks(tasks.data ?? [], 'all', me.userId, now).length;
  const late = filterTasks(tasks.data ?? [], 'overdue', me.userId, now).length;
  const share = SHARE_LEVELS.find((level) => level.id === me.shareLevel);

  // All of it at once, rather than each part pushing the next one down as it arrives.
  if ([events, polls, voted, tasks, links, activity].some((part) => part.loading && !part.data)) return <Spinner inline label="Loading" />;

  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-2 lg:items-start lg:gap-8">
      <div className="flex flex-col gap-3">
        <ShareAsk />
        {members.length === 1 ? (
          <Notice className="text-base">
            It&rsquo;s just you so far.{' '}
            {canInvite ? 'Invite your group, then find a time that works.' : 'Ask the owner to invite the rest of your group.'}
          </Notice>
        ) : null}

        {members.length === 1 && canInvite ? (
          <Link to={`${base}/members`} className={buttonClassName('primary')}>
            Invite people
          </Link>
        ) : (
          <Link to={`${base}/availability`} className={buttonClassName('primary')}>
            Find a time
          </Link>
        )}

        <div data-tour="space-tiles" className="grid grid-cols-2 gap-2">
          <Tile
            to={`${base}/calendar`}
            icon="calendar"
            label="Calendar"
            detail={
              events.data &&
              (next
                ? `${formatDateKey(epochToZoned(next.start, TIME_ZONE).date, 'weekday')} ${formatTimeIn(next.start, TIME_ZONE)}`
                : 'Nothing yet')
            }
          />
          <Tile
            to={`${base}/tasks`}
            icon="tasks"
            label="Tasks"
            detail={tasks.data && (open === 0 ? 'All done' : `${open} open`)}
            badge={late > 0 && <Badge tone="red">{late} late</Badge>}
          />
          <Tile
            to={`${base}/polls`}
            icon="poll"
            label="Polls"
            detail={polls.data && (openPolls.length === 0 ? 'None open' : `${openPolls.length} open`)}
            badge={toVote > 0 && <Badge tone="blue">Vote</Badge>}
          />
          <Tile
            to={`${base}/resources`}
            icon="link"
            label="Links and files"
            detail={links.data && (links.data.length === 0 ? 'None yet' : `${links.data.length} saved`)}
          />
          <Tile
            to={`${base}/members`}
            icon="users"
            label="Members"
            detail={`${members.length} ${members.length === 1 ? 'person' : 'people'}`}
          />
          <Tile to={`${base}/settings`} icon="settings" label="Settings" detail={share?.label} />
        </div>
      </div>

      <div className="flex flex-col gap-6">
        {upcoming.length > 0 && (
          <Section title="Coming up" tour="space-next" action={upcoming.length > 3 && <MoreLink to={`${base}/calendar`}>All</MoreLink>}>
            <ul className="flex flex-col gap-2">
              {upcoming.slice(0, 3).map(({ event, start, end }) => {
                const response = responseOf(event, me.userId);
                return (
                  <li key={`${event.id}-${start}`}>
                    <Link to={`${base}/events/${event.id}`} className={rowClassName}>
                      <DateChip date={epochToZoned(start, TIME_ZONE).date} />
                      <TwoLines
                        title={event.title}
                        detail={`${formatTimeIn(start, TIME_ZONE)} – ${formatTimeIn(end, TIME_ZONE)}`}
                      />
                      {response === 'pending' && <Badge tone="blue">Reply</Badge>}
                      {response === 'going' && <Badge tone="green">Going</Badge>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Section>
        )}

        {(activity.data ?? []).length > 0 && (
          <Section title="Lately" tour="lately">
            <ActivityList items={activity.data ?? []} viewerId={me.userId} />
          </Section>
        )}
      </div>
    </div>
  );
}

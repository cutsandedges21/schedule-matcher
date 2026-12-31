// src/features/spaces/PublicSpaces.tsx
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAsyncData } from '@/lib/useAsyncData';
import { messageOf } from '@/lib/supabaseErrors';
import { useBusyAction } from '@/lib/useBusyAction';
import { PICKABLE_SCHOOLS, schoolById } from '@/domain/schools';
import { MAX_SPACE_MEMBERS, spaceKindLabel } from '@/domain/spaces';
import type { PublicSpace } from '@/domain/spaceMappers';
import { TIME_ZONE, epochToZoned, formatDateKey, formatTimeIn } from '@/domain/zonedTime';
import { buttonClassName } from '@/components/Button';
import Chips from '@/components/Chips';
import EmptyState from '@/components/EmptyState';
import Icon from '@/components/Icon';
import { InlineEmpty, Notice } from '@/components/Layout';
import Spinner from '@/components/Spinner';
import { useToast } from '@/components/Toast';
import { joinPublicSpace, listPublicSpaces } from './api';
import { spaceColor } from './spaceColor';
import { useReportSpace } from './useReportSpace';

const ALL = 'all';
const shortName = (school: string) => schoolById(school).name.replace(' College', '');
const FILTERS = [{ value: ALL, label: 'All' }, ...PICKABLE_SCHOOLS.map((s) => ({ value: s.id, label: shortName(s.id) }))];

/**
 * Spaces anyone can walk into. The ones you could make the next meetup of come
 * first, which is the one thing this app knows that a notice board does not.
 */
export default function PublicSpaces() {
  const navigate = useNavigate();
  const toast = useToast();
  const report = useReportSpace();
  const { busy, run } = useBusyAction();
  const spaces = useAsyncData(listPublicSpaces, [], 'Could not load the public spaces.', 'spaces:public');
  const [school, setSchool] = useState(ALL);

  function join(space: PublicSpace) {
    void run(async () => {
      try {
        await joinPublicSpace(space.id);
        toast(`You’re in ${space.name}.`);
        navigate(`/spaces/${space.id}`);
      } catch (caught) {
        toast(messageOf(caught, 'Could not join that space.'), 'error');
        await spaces.reload();
      }
    });
  }

  if (spaces.loading && !spaces.data) return <Spinner inline label="Looking for spaces" />;
  if (!spaces.data) return <Notice tone="warning">{spaces.error}</Notice>;

  const start = (
    <Link to="/spaces/new?public=1" className={buttonClassName(spaces.data.length > 0 ? 'secondary' : 'primary')}>
      Start a public space
    </Link>
  );

  if (spaces.data.length === 0) {
    return (
      <EmptyState
        level={2}
        className="mx-0 mt-0"
        mood="awake"
        title="Start the first one"
        body="A sport, a class, cards at lunch. Anyone can find it and join."
        action={start}
      />
    );
  }

  // One for both colleges belongs under either.
  const shown = spaces.data.filter((space) => school === ALL || space.school === null || space.school === school);

  return (
    <>
      <Chips label="College" options={FILTERS} value={school} onChange={setSchool} />
      {shown.length === 0 ? (
        <InlineEmpty>Nothing for {shortName(school)} yet.</InlineEmpty>
      ) : (
        <ul data-tour="public-spaces" className="grid gap-2 lg:grid-cols-2">
          {shown.map((space) => (
            <PublicSpaceCard key={space.id} space={space} busy={busy} onJoin={() => join(space)} onReport={() => void report(space)} />
          ))}
        </ul>
      )}
      {start}
    </>
  );
}

function PublicSpaceCard({
  space,
  busy,
  onJoin,
  onReport,
}: {
  space: PublicSpace;
  busy: boolean;
  onJoin: () => void;
  onReport: () => void;
}) {
  const palette = spaceColor(space.id);
  const zone = TIME_ZONE;
  const facts = [
    `${space.memberCount} ${space.memberCount === 1 ? 'person' : 'people'}`,
    space.school && shortName(space.school),
  ].filter(Boolean);
  const pill = 'flex min-h-touch shrink-0 items-center rounded-full bg-night px-6 text-base font-semibold text-ink active:opacity-80';

  return (
    <li className={`relative flex flex-col justify-between gap-5 rounded-2xl p-5 ${palette.block} ${palette.text}`}>
      <div className="pr-9">
        <p className="text-sm">{spaceKindLabel(space.kind)}</p>
        <h2 className="mt-1 break-words text-heading font-medium leading-[1.1]">{space.name}</h2>
        {space.description && <p className="mt-2 line-clamp-3 break-words text-base leading-snug">{space.description}</p>}
      </div>

      <div className="flex flex-col gap-4">
        {space.nextStart !== null && (
          <p className="self-start rounded-full bg-night px-3.5 py-2 text-sm leading-none text-ink">
            {space.free ? <span className="font-semibold text-free">You’re free</span> : 'Meets'}{' '}
            {formatDateKey(epochToZoned(space.nextStart, zone).date)}, {formatTimeIn(space.nextStart, zone)}
          </p>
        )}
        <div className="flex min-h-touch items-center justify-between gap-3">
          <span className="min-w-0 text-base">{facts.join(', ')}</span>
          {space.joined ? (
            <Link to={`/spaces/${space.id}`} className={pill}>
              Open
            </Link>
          ) : space.memberCount >= MAX_SPACE_MEMBERS ? (
            <span className="shrink-0 px-2 text-base font-medium">Full</span>
          ) : (
            <button type="button" disabled={busy} onClick={onJoin} aria-label={`Join ${space.name}`} className={`${pill} disabled:opacity-40`}>
              Join
            </button>
          )}
        </div>
      </div>

      {!space.joined && (
        <button
          type="button"
          onClick={onReport}
          aria-label={`Report ${space.name}`}
          className="absolute right-1.5 top-1.5 flex min-h-touch min-w-touch items-center justify-center text-night opacity-50"
        >
          <Icon name="flag" className="h-[18px] w-[18px]" />
        </button>
      )}
    </li>
  );
}

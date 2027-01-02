// src/features/spaces/SpaceLayout.tsx
import { Suspense } from 'react';
import { Link, NavLink, Outlet, useLocation, useOutletContext, useParams } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import { useAsyncData } from '@/lib/useAsyncData';
import { canInSpace, spaceKindLabel } from '@/domain/spaces';
import type { Space, SpaceMember } from '@/domain/spaceMappers';
import BackButton from '@/components/BackButton';
import { buttonClassName } from '@/components/Button';
import Spinner from '@/components/Spinner';
import AvatarStack from '@/components/AvatarStack';
import EmptyState from '@/components/EmptyState';
import Icon from '@/components/Icon';
import { Notice } from '@/components/Layout';
import { getSpace, inviteUrl, listSpaceMembers } from './api';
import { SPACE_SECTIONS, spacePlace } from './sections';
import { spaceColor } from './spaceColor';
import { useShareSpace, useSpaceLinks } from './useShareSpace';

export interface SpaceContextValue {
  space: Space;
  members: SpaceMember[];
  /** The viewer's own membership — their role decides which controls render. */
  me: SpaceMember;
  /** Refetch the space and its member list, e.g. after a role change. */
  reload: () => Promise<void>;
}

/** For pages rendered inside a space; they can rely on space and membership being loaded. */
export function useSpace(): SpaceContextValue {
  return useOutletContext<SpaceContextValue>();
}

export async function loadSpace(spaceId: string): Promise<{ space: Space | null; members: SpaceMember[] }> {
  const [space, members] = await Promise.all([getSpace(spaceId), listSpaceMembers(spaceId)]);
  return { space, members };
}

/** In the header of the space's front page, where every member sees it. */
function ShareButton({ space, viewerId }: { space: Space; viewerId: string }) {
  const { share, busy, uncopied } = useShareSpace(space, viewerId, useSpaceLinks(space.id));
  return (
    <>
      <button
        type="button"
        onClick={share}
        disabled={busy}
        className="flex h-11 items-center gap-2 rounded-full bg-night pl-3.5 pr-4 text-base font-medium text-ink active:opacity-85 disabled:opacity-60"
      >
        <Icon name="share" className="h-5 w-5" />
        Share
      </button>
      {uncopied && <p className="order-last w-full select-all break-all text-sm">{inviteUrl(uncopied.code)}</p>}
    </>
  );
}

export default function SpaceLayout() {
  const { spaceId = '' } = useParams<{ spaceId: string }>();
  const { session } = useAuth();
  const { pathname } = useLocation();

  const { data, loading, error, reload } = useAsyncData(
    () => loadSpace(spaceId),
    [spaceId],
    'Could not load this space.',
    `spaces:one:${spaceId}`
  );

  if (loading && !data) return <Spinner label="Opening the space" />;

  if (error && !data) {
    return (
      <main className="flex flex-col items-start gap-4 px-4 pt-2">
        <BackButton to="/spaces" />
        <Notice tone="error">{error}</Notice>
        <button type="button" className={buttonClassName('secondary')} onClick={() => void reload()}>
          Try again
        </button>
      </main>
    );
  }

  const me = data?.members.find((m) => m.userId === session?.user.id);

  // RLS returns nothing both for a space that does not exist and for one the
  // viewer is not in, and the page says the same thing for both: confirming
  // that a private space exists is itself a leak.
  if (!data?.space || !me) {
    return (
      <main>
        <EmptyState
          title="Space not found"
          body="It may have been deleted, or you are not a member. If someone sent you an invite link, open that link instead."
          action={
            <Link to="/spaces" className={buttonClassName('primary')}>
              Your spaces
            </Link>
          }
        />
      </main>
    );
  }

  const context: SpaceContextValue = { space: data.space, members: data.members, me, reload };

  const base = `/spaces/${spaceId}`;
  const place = spacePlace(pathname.slice(base.length));
  const palette = spaceColor(spaceId);

  return (
    <main className="flex flex-col gap-5 px-4 pt-2">
      {place === null ? (
        <header className={`flex flex-col gap-8 rounded-3xl p-5 ${palette.block} ${palette.text}`}>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/spaces"
              aria-label="All spaces"
              className="mr-auto flex h-11 w-11 items-center justify-center rounded-full bg-night text-ink"
            >
              <Icon name="arrow-left" className="h-5 w-5" />
            </Link>
            {/* Everyone inside should know when a stranger can walk in. */}
            {data.space.visibility === 'public' ? (
              <span className="rounded-full bg-night px-3.5 py-2 text-sm font-medium leading-none text-ink">Public</span>
            ) : (
              <span className="flex h-11 w-9 items-center justify-center">
                <span className="sr-only">Private</span>
                <Icon name="lock" className="h-5 w-5" />
              </span>
            )}
            {canInSpace({ role: me.role, membersCanInvite: data.space.membersCanInvite }, 'invite') && (
              <ShareButton space={data.space} viewerId={me.userId} />
            )}
          </div>
          <div>
            <h1 className="break-words text-title font-medium">{data.space.name}</h1>
            {data.space.description && <p className="mt-2 whitespace-pre-line text-base">{data.space.description}</p>}
            <div className="mt-4 flex items-center justify-between gap-3">
              <AvatarStack usernames={data.members.map((m) => m.profile.username)} />
              <span className="shrink-0 text-base">{spaceKindLabel(data.space.kind)}</span>
            </div>
          </div>
        </header>
      ) : (
        <header className="flex flex-col gap-4">
          <Link
            to={place.back ? `${base}/${place.back}` : base}
            className="flex min-h-touch max-w-full items-center gap-2 self-start rounded-full bg-surface pl-3 pr-4 text-base font-medium active:bg-raised lg:hidden"
          >
            <Icon name="arrow-left" className="h-5 w-5 shrink-0" />
            {place.backLabel === null && <span className={`h-3 w-3 shrink-0 rounded-full ${palette.block}`} />}
            <span className="truncate">{place.backLabel ?? data.space.name}</span>
          </Link>
          {place.title && <h1 className="text-title font-medium">{place.title}</h1>}
        </header>
      )}

      {/* A phone has the tiles on the space's front page instead: a row of eight
          tabs used to run off the side of the screen, with nothing to say that
          Members and Settings were there. */}
      <nav aria-label="Space sections" className="order-first hidden lg:block">
        <ul className="flex gap-1">
          {[{ to: '', label: data.space.name }, ...SPACE_SECTIONS].map((section) => (
            <li key={section.to} className="min-w-0">
              <NavLink
                to={section.to}
                end={section.to === ''}
                className={({ isActive }) =>
                  `flex min-h-touch items-center rounded-full px-4 text-[15px] font-medium ${
                    isActive ? 'bg-raised text-ink' : 'text-muted hover:text-ink'
                  }`
                }
              >
                <span className="max-w-[14rem] truncate">{section.label}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <Suspense fallback={<Spinner inline label="Loading" />}>
        <Outlet context={context} />
      </Suspense>
    </main>
  );
}

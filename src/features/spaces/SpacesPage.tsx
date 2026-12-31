// src/features/spaces/SpacesPage.tsx
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import { useAsyncData, type AsyncData } from '@/lib/useAsyncData';
import { messageOf } from '@/lib/supabaseErrors';
import { useBusyAction } from '@/lib/useBusyAction';
import { extractInviteCode, spaceKindLabel } from '@/domain/spaces';
import type { MyInvitation, MySpace } from '@/domain/spaceMappers';
import Button, { buttonClassName } from '@/components/Button';
import EmptyState from '@/components/EmptyState';
import Icon from '@/components/Icon';
import Spinner from '@/components/Spinner';
import { TextField } from '@/components/Field';
import { Notice, PageHeader } from '@/components/Layout';
import SegmentedControl from '@/components/SegmentedControl';
import { useToast } from '@/components/Toast';
import { useNotifications } from '@/features/notifications/NotificationsProvider';
import {
  acceptInvitation,
  deleteInvitation,
  listMyInvitations,
  listMySpaces,
  updateMyMembership,
} from './api';
import PublicSpaces from './PublicSpaces';
import { spaceColor } from './spaceColor';

type Tab = 'yours' | 'public';

const TABS: { value: Tab; label: string }[] = [
  { value: 'yours', label: 'Yours' },
  { value: 'public', label: 'Public' },
];

export default function SpacesPage() {
  // In the address, so that back from a space returns to the list it came from.
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('show') === 'public' ? 'public' : 'yours';
  const spaces = useAsyncData(listMySpaces, [], 'Could not load your spaces.', 'spaces:mine');

  if (spaces.loading && !spaces.data) return <Spinner label="Loading your spaces" />;

  return (
    <main className="flex flex-col gap-6 px-4 pt-2">
      <PageHeader
        title="Spaces"
        actions={
          tab === 'yours' &&
          (spaces.data ?? []).length > 0 && (
            <Link to="/spaces/new" className={buttonClassName('primary', 'gap-1.5 pl-3.5', 'sm')}>
              <Icon name="plus" className="h-4 w-4" />
              New
            </Link>
          )
        }
      />
      <SegmentedControl
        label="Which spaces"
        options={TABS}
        value={tab}
        onChange={(next) => setParams(next === 'public' ? { show: 'public' } : {}, { replace: true })}
      />
      {tab === 'public' ? <PublicSpaces /> : <YourSpaces spaces={spaces} />}
    </main>
  );
}

function YourSpaces({ spaces }: { spaces: AsyncData<MySpace[]> }) {
  const { session } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const { refresh: refreshBadge } = useNotifications();
  const invitations = useAsyncData(listMyInvitations, [], 'Could not load your invitations.', 'spaces:invitations');
  const [busyInvitation, setBusyInvitation] = useState<string | null>(null);
  const { run } = useBusyAction();
  const [invitationError, setInvitationError] = useState<string | null>(null);
  const [joinInput, setJoinInput] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);

  function answer(invitation: MyInvitation, accept: boolean) {
    void run(async () => {
      setBusyInvitation(invitation.id);
      setInvitationError(null);
      try {
        if (accept) {
          const spaceId = await acceptInvitation(invitation.id);
          toast(`You joined ${invitation.spaceName}.`);
          void refreshBadge();
          navigate(`/spaces/${spaceId}`);
          return;
        }
        await deleteInvitation(invitation.id);
        toast('Invitation declined.', 'info');
        void refreshBadge();
        await invitations.reload();
      } catch (caught) {
        setInvitationError(messageOf(caught, 'Could not answer that invitation.'));
      } finally {
        setBusyInvitation(null);
      }
    });
  }

  async function togglePin(space: MySpace) {
    if (!session) return;
    const next = !space.pinned;
    // Optimistic: the star flips under the finger; a failure flips it back.
    spaces.setData((current) => (current ?? []).map((s) => (s.id === space.id ? { ...s, pinned: next } : s)));
    try {
      await updateMyMembership(space.id, session.user.id, { pinned: next });
    } catch (caught) {
      spaces.setData((current) => (current ?? []).map((s) => (s.id === space.id ? { ...s, pinned: !next } : s)));
      toast(messageOf(caught, 'Could not update that space.'), 'error');
    }
  }

  function join(event: FormEvent) {
    event.preventDefault();
    const code = extractInviteCode(joinInput);
    if (!code) {
      setJoinError('That does not look like an invite link. Paste the whole link you were sent.');
      return;
    }
    navigate(`/join/${code}`);
  }

  const list = [...(spaces.data ?? [])].sort(
    (a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt)
  );
  const pending = invitations.data ?? [];

  return (
    <>
      {spaces.error && <Notice tone="warning">{spaces.error}</Notice>}

      {pending.length > 0 && (
        <div>
          {invitationError && <Notice tone="error" className="mb-2">{invitationError}</Notice>}
          <ul className="flex flex-col gap-2">
            {pending.map((invitation) => {
              const busy = busyInvitation === invitation.id;
              return (
                <li key={invitation.id} className="rounded-2xl bg-ink p-5 text-night">
                  <p className="text-sm">
                    {invitation.invitedByUsername ? `@${invitation.invitedByUsername} invited you to` : 'You are invited to'}
                  </p>
                  <p className="truncate text-heading font-medium">{invitation.spaceName}</p>
                  <div className="mt-4 flex gap-2">
                    <Button size="sm" className="flex-1 bg-night text-ink active:bg-raised" disabled={busy} onClick={() => answer(invitation, true)}>
                      {busy ? 'One sec…' : 'Join'}
                    </Button>
                    <Button size="sm" variant="ghost" className="text-night active:bg-black/10" disabled={busy} onClick={() => answer(invitation, false)}>
                      No thanks
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {list.length === 0 && !spaces.error ? (
        <EmptyState
          level={2}
          className="mx-0 mt-0"
          mood="awake"
          title="Start one for your group"
          body="A class, a project, your roommates. Find a time, plan it, split the work."
          action={<Link to="/spaces/new" className={buttonClassName('primary')}>New space</Link>}
        />
      ) : (
        <ul data-tour="spaces" className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {list.map((space) => {
            const palette = spaceColor(space.id);
            return (
              // The star is a sibling of the link, never inside it: a button may
              // not sit in an <a>.
              <li key={space.id} className="relative">
                <Link
                  to={`/spaces/${space.id}`}
                  className={`flex h-44 flex-col justify-between rounded-2xl p-5 transition-transform max-[359px]:p-4 active:scale-[0.98] motion-reduce:transform-none ${palette.block} ${palette.text}`}
                >
                  <span className="truncate pr-7 text-sm">{spaceKindLabel(space.kind)}</span>
                  <span>
                    {/* A step smaller on the narrowest phones, or a long word breaks in half. */}
                    <span className="line-clamp-3 break-words text-heading font-medium leading-[1.1] max-[359px]:text-lg max-[359px]:leading-tight">
                      {space.name}
                    </span>
                    <span className="mt-1.5 flex items-center justify-between gap-2 text-sm">
                      {space.memberCount} {space.memberCount === 1 ? 'person' : 'people'}
                      {space.visibility === 'private' && (
                        <>
                          <span className="sr-only">Private</span>
                          <Icon name="lock" className="h-4 w-4 shrink-0" />
                        </>
                      )}
                    </span>
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => void togglePin(space)}
                  aria-pressed={space.pinned}
                  aria-label={space.pinned ? `Unpin ${space.name}` : `Pin ${space.name}`}
                  className={`absolute right-1.5 top-1.5 flex min-h-touch min-w-touch items-center justify-center text-night ${space.pinned ? '' : 'opacity-50'}`}
                >
                  <Icon name="star" filled={space.pinned} className="h-5 w-5" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <details className="group rounded-2xl bg-surface px-5">
        <summary className="flex min-h-[60px] items-center justify-between gap-3 text-base">
          Have an invite link?
          <Icon name="chevron-down" className="h-5 w-5 shrink-0 text-muted transition-transform group-open:rotate-180" />
        </summary>
        <form onSubmit={join} className="flex items-start gap-2 pb-5">
          <div className="min-w-0 flex-1">
            <TextField
              label="Invite link or code"
              hideLabel
              placeholder="Paste it here"
              value={joinInput}
              onChange={(event) => {
                setJoinInput(event.target.value);
                setJoinError(null);
              }}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              error={joinError}
            />
          </div>
          <Button type="submit" disabled={joinInput.trim().length === 0}>
            Open
          </Button>
        </form>
      </details>
    </>
  );
}

// src/features/spaces/InvitePanel.tsx
import { useState } from 'react';
import { useAsyncData } from '@/lib/useAsyncData';
import { messageOf } from '@/lib/supabaseErrors';
import { useBusyAction } from '@/lib/useBusyAction';
import { shareOrCopy } from '@/lib/clipboard';
import { nowMs } from '@/lib/pretend';
import { inviteLinkState } from '@/domain/spaces';
import { TIME_ZONE, epochToZoned, formatDateKey } from '@/domain/zonedTime';
import type { Space, SpaceInvite } from '@/domain/spaceMappers';
import type { Profile } from '@/domain/types';
import { useProfileSearch } from '@/features/friends/useProfileSearch';
import Button from '@/components/Button';
import { SelectField, TextField } from '@/components/Field';
import Icon from '@/components/Icon';
import { Notice } from '@/components/Layout';
import { useConfirm } from '@/components/ConfirmDialog';
import { useToast } from '@/components/Toast';
import Avatar from '@/components/Avatar';
import TwoLines from '@/components/TwoLines';
import {
  createSpaceInvite,
  deleteInvitation,
  inviteByUsername,
  inviteUrl,
  listPendingInvitees,
  listSpaceInvites,
  revokeSpaceInvite,
} from './api';

const EXPIRY_OPTIONS = [
  { value: '24', label: '1 day' },
  { value: '168', label: '7 days' },
  { value: '720', label: '30 days' },
  { value: 'never', label: 'Never' },
] as const;

const USES_OPTIONS = [
  { value: 'unlimited', label: 'No limit' },
  { value: '1', label: '1 person' },
  { value: '5', label: '5 people' },
  { value: '10', label: '10 people' },
  { value: '25', label: '25 people' },
  { value: '50', label: '50 people' },
] as const;

function formatInstant(iso: string): string {
  return formatDateKey(epochToZoned(Date.parse(iso), TIME_ZONE).date);
}

export default function InvitePanel({
  space,
  memberIds,
  canManageInvites,
  viewerId,
}: {
  space: Space;
  /** Whoever is already in, so the search can say so instead of offering them. */
  memberIds: ReadonlySet<string>;
  canManageInvites: boolean;
  viewerId: string;
}) {
  const toast = useToast();
  const confirm = useConfirm();
  const links = useAsyncData(() => listSpaceInvites(space.id), [space.id], 'Could not load invite links.', `spaces:links:${space.id}`);
  const pending = useAsyncData(() => listPendingInvitees(space.id), [space.id], 'Could not load invitations.', `spaces:invited:${space.id}`);

  const [query, setQuery] = useState('');
  const search = useProfileSearch(query, viewerId);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [expiry, setExpiry] = useState<string>('168');
  const [uses, setUses] = useState<string>('unlimited');
  const [linkError, setLinkError] = useState<string | null>(null);
  /** The link to spell out, once the browser has refused to copy it. */
  const [uncopied, setUncopied] = useState<string | null>(null);
  const action = useBusyAction();

  function sendInvite(person: Profile) {
    void action.run(async () => {
      setInviteError(null);
      try {
        await inviteByUsername(space.id, person.username);
        toast(`Invitation sent to @${person.username}.`);
        setQuery('');
        await pending.reload();
      } catch (caught) {
        setInviteError(messageOf(caught, 'Could not send that invitation.'));
      }
    });
  }

  function makeLink() {
    void action.run(async () => {
      setLinkError(null);
      try {
        const invite = await createSpaceInvite(space.id, {
          expiresInHours: expiry === 'never' ? null : Number(expiry),
          maxUses: uses === 'unlimited' ? null : Number(uses),
        });
        links.setData((current) => [invite, ...(current ?? [])]);
        // Not shared automatically: the share sheet and the clipboard both
        // need a fresh tap, and Safari refuses them once a network round trip
        // has passed since the click. The new link is first in the list,
        // with its own Share button.
        toast('Link created. Tap Share to send it.');
      } catch (caught) {
        setLinkError(messageOf(caught, 'Could not create an invite link.'));
      }
    });
  }

  async function share(invite: SpaceInvite) {
    try {
      const result = await shareOrCopy({
        title: space.name,
        text: `Join "${space.name}" on Schedule Matcher.`,
        url: inviteUrl(invite.code),
      });
      if (result === 'copied') toast('Link copied.');
    } catch {
      setUncopied(invite.id);
      toast('Could not copy it. Press and hold the link instead.', 'error');
    }
  }

  async function turnOff(invite: SpaceInvite) {
    const ok = await confirm({
      title: 'Turn off this link?',
      body: 'Anyone who has it will no longer be able to join. People who already joined stay in.',
      confirmLabel: 'Turn off',
      destructive: true,
    });
    if (!ok) return;
    void action.run(async () => {
      try {
        await revokeSpaceInvite(invite.id);
        toast('Link turned off.', 'info');
        await links.reload();
      } catch (caught) {
        toast(messageOf(caught, 'Could not turn off that link.'), 'error');
      }
    });
  }

  async function cancelInvitation(id: string, name: string) {
    const ok = await confirm({ title: `Withdraw the invitation to @${name}?`, confirmLabel: 'Withdraw' });
    if (!ok) return;
    void action.run(async () => {
      try {
        await deleteInvitation(id);
        await pending.reload();
      } catch (caught) {
        toast(messageOf(caught, 'Could not withdraw that invitation.'), 'error');
      }
    });
  }

  const now = nowMs();
  const activeLinks = (links.data ?? []).filter((invite) => inviteLinkState(invite, now) === 'active');
  const pendingList = pending.data ?? [];
  const invitedIds = new Set(pendingList.map((invitation) => invitation.invitee.id));
  const shareWord = typeof navigator !== 'undefined' && 'share' in navigator ? 'Share' : 'Copy';

  return (
    <div data-tour="invite-people" className="flex flex-col gap-3 rounded-2xl bg-surface p-5">
      <h2 className="text-heading font-medium">Invite people</h2>

      <div className="flex flex-col gap-2">
        <TextField
          label="Find by name or username"
          hideLabel
          placeholder="Name or username"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setInviteError(null);
          }}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
        />
        {(inviteError ?? search.error) && <Notice tone="error">{inviteError ?? search.error}</Notice>}
        {search.nobody && <p className="px-2 text-base text-muted">Nobody found.</p>}
        {search.people.length > 0 && (
          <ul className="flex flex-col gap-2" aria-label="People found">
            {search.people.map((person) => {
              const already = memberIds.has(person.id) ? 'Already in' : invitedIds.has(person.id) ? 'Invited' : null;
              return (
                <li key={person.id} className="flex min-h-[64px] items-center gap-3 rounded-xl bg-raised px-4 py-2.5">
                  <Avatar username={person.username} />
                  <TwoLines title={`@${person.username}`} detail={person.displayName ?? ''} />
                  {already ? (
                    <span className="shrink-0 text-sm text-muted">{already}</span>
                  ) : (
                    <Button
                      size="sm"
                      aria-label={`Invite @${person.username}`}
                      disabled={action.busy}
                      onClick={() => sendInvite(person)}
                    >
                      Invite
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {links.error && <Notice tone="warning">{links.error}</Notice>}

      {activeLinks.length > 0 && (
        <ul className="flex flex-col gap-2">
          {activeLinks.map((invite) => (
            <li key={invite.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-raised py-2 pl-4 pr-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-medium">Invite link</p>
                <p className="truncate text-sm text-muted">
                  {invite.expiresAt ? `Until ${formatInstant(invite.expiresAt)}` : 'Never expires'},{' '}
                  {invite.maxUses === null ? `${invite.useCount} joined` : `${invite.useCount} of ${invite.maxUses} used`}
                </p>
              </div>
              {(canManageInvites || invite.createdBy === viewerId) && (
                <button
                  type="button"
                  aria-label="Turn off this link"
                  onClick={() => void turnOff(invite)}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted active:bg-high"
                >
                  <Icon name="x" className="h-5 w-5" />
                </button>
              )}
              <Button size="sm" onClick={() => void share(invite)}>
                {shareWord}
              </Button>
              {uncopied === invite.id && (
                <p className="w-full select-all break-all pb-2 pr-2 text-sm text-muted">{inviteUrl(invite.code)}</p>
              )}
            </li>
          ))}
        </ul>
      )}

      {activeLinks.length === 0 ? (
        <Button variant="secondary" onClick={makeLink} disabled={action.busy}>
          Make an invite link
        </Button>
      ) : null}
      {linkError && <Notice tone="error">{linkError}</Notice>}

      <details className="group">
        <summary className="flex min-h-touch items-center justify-between gap-3 text-base text-muted">
          Link settings
          <Icon name="chevron-down" className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180" />
        </summary>
        <div className="mt-2 flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2">
            <SelectField label="Works for" value={expiry} onChange={(e) => setExpiry(e.target.value)} options={EXPIRY_OPTIONS} />
            <SelectField label="Used by" value={uses} onChange={(e) => setUses(e.target.value)} options={USES_OPTIONS} />
          </div>
          <Button variant="secondary" size="sm" onClick={makeLink} disabled={action.busy}>
            New link with these
          </Button>
        </div>
      </details>

      {pendingList.length > 0 && (
        <ul className="flex flex-col gap-1 border-t border-line pt-3" aria-label="Waiting for an answer">
          {pendingList.map((invitation) => (
            <li key={invitation.id} className="flex min-h-[52px] items-center gap-3">
              <Avatar username={invitation.invitee.username} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base">@{invitation.invitee.username}</span>
                <span className="block text-sm text-muted">Invited</span>
              </span>
              {(canManageInvites || invitation.invitedBy === viewerId) && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void cancelInvitation(invitation.id, invitation.invitee.username)}
                >
                  Withdraw
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

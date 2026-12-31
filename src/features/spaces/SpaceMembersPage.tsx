// src/features/spaces/SpaceMembersPage.tsx
import { messageOf } from '@/lib/supabaseErrors';
import { useBusyAction } from '@/lib/useBusyAction';
import {
  canInSpace,
  canRemoveMember,
  compareMembers,
  ROLE_LABELS,
} from '@/domain/spaces';
import type { SpaceMember } from '@/domain/spaceMappers';
import Avatar from '@/components/Avatar';
import Button from '@/components/Button';
import Icon from '@/components/Icon';
import { useConfirm } from '@/components/ConfirmDialog';
import { useToast } from '@/components/Toast';
import { useSpace } from './SpaceLayout';
import InvitePanel from './InvitePanel';
import { removeMember, setMemberRole, transferOwnership } from './api';

export default function SpaceMembersPage() {
  const { space, members, me, reload } = useSpace();
  const confirm = useConfirm();
  const toast = useToast();
  const { busy, run } = useBusyAction();

  const ctx = { role: me.role, membersCanInvite: space.membersCanInvite };
  const sorted = [...members].sort(compareMembers);

  async function act(
    member: SpaceMember,
    kind: 'promote' | 'demote' | 'transfer' | 'remove'
  ) {
    const name = `@${member.profile.username}`;
    const prompts = {
      promote: {
        title: `Make ${name} an admin?`,
        body: 'Admins can invite and remove members and edit or close anything in the space.',
        confirmLabel: 'Make admin',
        destructive: false,
      },
      demote: {
        title: `Remove ${name}'s admin role?`,
        body: 'They stay in the space as a regular member.',
        confirmLabel: 'Make member',
        destructive: false,
      },
      transfer: {
        title: `Make ${name} the owner?`,
        body: 'You become an admin. Only the owner can delete the space, change roles or hand ownership on.',
        confirmLabel: 'Transfer ownership',
        destructive: true,
      },
      remove: {
        title: `Remove ${name} from ${space.name}?`,
        body: 'They lose access to everything in this space. They can come back only if an admin invites them.',
        confirmLabel: 'Remove',
        destructive: true,
      },
    } as const;

    if (!(await confirm(prompts[kind]))) return;

    void run(async () => {
      try {
        if (kind === 'promote') await setMemberRole(space.id, member.userId, 'admin');
        if (kind === 'demote') await setMemberRole(space.id, member.userId, 'member');
        if (kind === 'transfer') await transferOwnership(space.id, member.userId);
        if (kind === 'remove') await removeMember(space.id, member.userId);
        await reload();
        toast(
          kind === 'remove'
            ? `${name} was removed.`
            : kind === 'transfer'
              ? `${name} now owns the space.`
              : `${name} is now ${kind === 'promote' ? 'an admin' : 'a member'}.`
        );
      } catch (caught) {
        toast(messageOf(caught, 'That change did not go through.'), 'error');
      }
    });
  }

  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-2 lg:items-start lg:gap-10">
      <ul data-tour="members" className="flex flex-col gap-2">
        {sorted.map((member) => {
          const isMe = member.userId === me.userId;
          const canRemove = canRemoveMember({ id: me.userId, role: me.role }, { id: member.userId, role: member.role });
          const canChangeRole = canInSpace(ctx, 'change_roles') && !isMe;
          const manageable = (canChangeRole || canRemove) && member.role !== 'owner';
          const facts = [
            member.role !== 'member' && ROLE_LABELS[member.role],
            member.shareLevel === 'hidden' && 'not sharing a schedule',
          ].filter(Boolean);

          const row = (
            <>
              <Avatar username={member.profile.username} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base font-medium">{isMe ? 'You' : `@${member.profile.username}`}</span>
                {(facts.length > 0 || member.profile.displayName) && (
                  <span className="block truncate text-sm text-muted">
                    {[!isMe && member.profile.displayName, ...facts].filter(Boolean).join(', ')}
                  </span>
                )}
              </span>
            </>
          );

          return (
            <li key={member.userId} className="rounded-xl bg-surface">
              {manageable ? (
                <details className="group">
                  <summary className="flex min-h-[64px] items-center gap-3 px-4 py-3">
                    {row}
                    <Icon name="chevron-down" className="h-5 w-5 shrink-0 text-faint transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="flex flex-wrap gap-2 px-4 pb-4">
                    {canChangeRole && member.role === 'member' && (
                      <Button size="sm" variant="secondary" disabled={busy} onClick={() => void act(member, 'promote')}>
                        Make admin
                      </Button>
                    )}
                    {canChangeRole && member.role === 'admin' && (
                      <Button size="sm" variant="secondary" disabled={busy} onClick={() => void act(member, 'demote')}>
                        Remove as admin
                      </Button>
                    )}
                    {canInSpace(ctx, 'transfer_ownership') && (
                      <Button size="sm" variant="secondary" disabled={busy} onClick={() => void act(member, 'transfer')}>
                        Make owner
                      </Button>
                    )}
                    {canRemove && (
                      <Button size="sm" variant="ghost" className="text-coral" disabled={busy} onClick={() => void act(member, 'remove')}>
                        Remove
                      </Button>
                    )}
                  </div>
                </details>
              ) : (
                <div className="flex min-h-[64px] items-center gap-3 px-4 py-3">{row}</div>
              )}
            </li>
          );
        })}
      </ul>

      {canInSpace(ctx, 'invite') && (
        <InvitePanel
          space={space}
          memberIds={new Set(members.map((member) => member.userId))}
          canManageInvites={canInSpace(ctx, 'manage_invites')}
          viewerId={me.userId}
        />
      )}
    </div>
  );
}

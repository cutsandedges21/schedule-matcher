// src/features/spaces/SpaceSettingsPage.tsx
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { messageOf } from '@/lib/supabaseErrors';
import { useBusyAction } from '@/lib/useBusyAction';
import {
  canInSpace,
  PUBLIC_SHARE_LEVELS,
  SHARE_LEVELS,
  SPACE_DESCRIPTION_MAX,
  SPACE_NAME_MAX,
  validateSpaceDraft,
  type ShareLevel,
  type SpaceDraftErrors,
  type SpaceKind,
} from '@/domain/spaces';
import Button from '@/components/Button';
import { CheckboxField, TextAreaField, TextField } from '@/components/Field';
import { Notice } from '@/components/Layout';
import TimeZoneSelect from '@/components/TimeZoneSelect';
import { useConfirm } from '@/components/ConfirmDialog';
import { useToast } from '@/components/Toast';
import SpaceKindPicker from './SpaceKindPicker';
import { useSpace } from './SpaceLayout';
import WhoCanJoin from './WhoCanJoin';
import { useReportSpace } from './useReportSpace';
import { deleteSpace, leaveSpace, updateMyMembership, updateSpace } from './api';

export default function SpaceSettingsPage() {
  const { space, members, me, reload } = useSpace();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();
  const { busy, run } = useBusyAction();

  const ctx = { role: me.role, membersCanInvite: space.membersCanInvite };
  const canEdit = canInSpace(ctx, 'edit_settings');
  const isOwner = me.role === 'owner';
  const isPublic = space.visibility === 'public';
  const alone = members.length === 1;
  const report = useReportSpace();

  const [name, setName] = useState(space.name);
  const [kind, setKind] = useState<SpaceKind>(space.kind);
  const [description, setDescription] = useState(space.description ?? '');
  const [timezone, setTimezone] = useState(space.timezone);
  const [membersCanInvite, setMembersCanInvite] = useState(space.membersCanInvite);
  const [errors, setErrors] = useState<SpaceDraftErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);

  const dirty =
    name !== space.name ||
    kind !== space.kind ||
    description !== (space.description ?? '') ||
    timezone !== space.timezone ||
    membersCanInvite !== space.membersCanInvite;

  function save(event: FormEvent) {
    event.preventDefault();
    const found = validateSpaceDraft({ name, description, timezone });
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    void run(async () => {
      setSaveError(null);
      try {
        await updateSpace(space.id, { name: name.trim(), kind, description, timezone, membersCanInvite });
        await reload();
        toast('Settings saved.');
      } catch (caught) {
        setSaveError(messageOf(caught, 'Could not save the settings.'));
      }
    });
  }

  function chooseShareLevel(level: ShareLevel) {
    if (level === me.shareLevel) return;
    void run(async () => {
      try {
        await updateMyMembership(space.id, me.userId, { shareLevel: level });
        await reload();
        toast('Sharing updated.');
      } catch (caught) {
        toast(messageOf(caught, 'Could not change your sharing.'), 'error');
      }
    });
  }

  function togglePinned() {
    void run(async () => {
      try {
        await updateMyMembership(space.id, me.userId, { pinned: !me.pinned });
        await reload();
      } catch (caught) {
        toast(messageOf(caught, 'Could not update that.'), 'error');
      }
    });
  }

  async function leave() {
    const ok = await confirm({
      title: alone ? `Leave and delete ${space.name}?` : `Leave ${space.name}?`,
      body: alone
        ? 'You are the only member, so the space and everything in it will be deleted.'
        : `You lose access to its calendar, tasks and polls. ${isPublic ? 'You can join again any time.' : 'You can rejoin only with a new invitation.'}`,
      confirmLabel: alone ? 'Leave and delete' : 'Leave',
      destructive: true,
    });
    if (!ok) return;
    void run(async () => {
      try {
        await leaveSpace(space.id);
        toast(alone ? 'Space deleted.' : `You left ${space.name}.`, 'info');
        navigate('/spaces', { replace: true });
      } catch (caught) {
        toast(messageOf(caught, 'Could not leave the space.'), 'error');
      }
    });
  }

  async function remove() {
    const ok = await confirm({
      title: `Delete ${space.name}?`,
      body: `Its events, tasks, polls and resources are deleted for all ${members.length} members. This cannot be undone.`,
      confirmLabel: 'Delete forever',
      destructive: true,
      requireText: space.name,
    });
    if (!ok) return;
    void run(async () => {
      try {
        await deleteSpace(space.id);
        toast('Space deleted.', 'info');
        navigate('/spaces', { replace: true });
      } catch (caught) {
        toast(messageOf(caught, 'Could not delete the space.'), 'error');
      }
    });
  }

  return (
    <div className="flex flex-col gap-8 lg:grid lg:grid-cols-2 lg:items-start lg:gap-10">
      <div className="flex flex-col gap-3">
        <h2 className="text-heading font-medium">What they see of your schedule</h2>
        <fieldset className="flex flex-col gap-2" disabled={busy}>
          <legend className="sr-only">What members of this space can see</legend>
          {(isPublic ? PUBLIC_SHARE_LEVELS : SHARE_LEVELS).map((level) => (
            <label key={level.id} className="flex cursor-pointer items-center gap-4 rounded-xl bg-surface px-4 py-3.5">
              <input
                type="radio"
                name="share-level"
                checked={me.shareLevel === level.id}
                onChange={() => chooseShareLevel(level.id)}
              />
              <span>
                <span className="block text-base font-medium">{level.label}</span>
                <span className="block text-sm text-muted">{level.description}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <p className="text-sm text-muted">Only for {space.name}. Your other spaces have their own setting.</p>
        <CheckboxField label="Pin to the top of my spaces" checked={me.pinned} onChange={togglePinned} disabled={busy} />
      </div>

      <div className="flex flex-col gap-8">
        <WhoCanJoin />

        {canEdit ? (
          <form onSubmit={save} className="flex flex-col gap-5" noValidate>
            <h2 className="text-heading font-medium">This space</h2>
            <TextField
              label="Name"
              value={name}
              maxLength={SPACE_NAME_MAX}
              onChange={(event) => setName(event.target.value)}
              error={errors.name}
            />
            <TextAreaField
              label="Description"
              hint={isPublic && 'Everyone can read this, so leave out where you meet.'}
              value={description}
              maxLength={SPACE_DESCRIPTION_MAX}
              onChange={(event) => setDescription(event.target.value)}
              error={errors.description}
            />
            <SpaceKindPicker value={kind} onChange={setKind} />
            <CheckboxField
              label="Members can invite people"
              checked={membersCanInvite}
              onChange={(event) => setMembersCanInvite(event.target.checked)}
            />
            <TimeZoneSelect
              value={timezone}
              onChange={setTimezone}
              hint="Meeting times in this space are shown in this zone."
              error={errors.timezone}
            />
            {saveError && <Notice tone="error">{saveError}</Notice>}
            <Button type="submit" disabled={busy || !dirty}>
              {busy ? 'Saving…' : 'Save changes'}
            </Button>
          </form>
        ) : (
          <p className="text-base text-muted">Only the owner and admins can change this space&rsquo;s name and settings.</p>
        )}

        <div className="flex flex-col gap-2">
          {isOwner && !alone ? (
            <p className="text-sm text-muted">You own this space. To leave it, make someone else the owner in Members first.</p>
          ) : (
            <Button variant="secondary" className="text-coral" disabled={busy} onClick={() => void leave()}>
              Leave space
            </Button>
          )}
          {isOwner && (
            <Button variant="ghost" className="text-coral" disabled={busy} onClick={() => void remove()}>
              Delete space
            </Button>
          )}
          {!isOwner && (
            <Button variant="ghost" disabled={busy} onClick={() => void report(space)}>
              Report this space
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

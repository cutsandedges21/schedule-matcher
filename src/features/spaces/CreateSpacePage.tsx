// src/features/spaces/CreateSpacePage.tsx
import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import { messageOf } from '@/lib/supabaseErrors';
import { useBusyAction } from '@/lib/useBusyAction';
import {
  SPACE_DESCRIPTION_MAX,
  SPACE_NAME_MAX,
  validateSpaceDraft,
  VISIBILITIES,
  type SpaceDraftErrors,
  type SpaceKind,
  type Visibility,
} from '@/domain/spaces';
import { PICKABLE_SCHOOLS } from '@/domain/schools';
import { browserTimeZone, timeZoneCity } from '@/domain/zonedTime';
import BackButton from '@/components/BackButton';
import Button from '@/components/Button';
import { TextAreaField, TextField } from '@/components/Field';
import { Notice, PageHeader } from '@/components/Layout';
import MoreOptions from '@/components/MoreOptions';
import SegmentedControl from '@/components/SegmentedControl';
import TimeZoneSelect from '@/components/TimeZoneSelect';
import { useToast } from '@/components/Toast';
import SchoolChoice from './SchoolChoice';
import SpaceKindPicker from './SpaceKindPicker';
import { createSpace, setSpaceVisibility } from './api';

const WHO = VISIBILITIES.map(({ id, label }) => ({ value: id, label }));

export default function CreateSpacePage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { profile } = useAuth();
  const [params] = useSearchParams();
  const [name, setName] = useState('');
  const [visibility, setVisibility] = useState<Visibility>(params.has('public') ? 'public' : 'private');
  const [school, setSchool] = useState(() => PICKABLE_SCHOOLS.find((s) => s.id === profile?.school)?.id ?? null);
  const [kind, setKind] = useState<SpaceKind>(params.has('public') ? 'club' : 'friends');
  const [description, setDescription] = useState('');
  const [timezone, setTimezone] = useState(() => browserTimeZone());
  const [errors, setErrors] = useState<SpaceDraftErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const { busy: saving, run } = useBusyAction();

  function submit(event: FormEvent) {
    event.preventDefault();
    const found = validateSpaceDraft({ name, description, timezone });
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    void run(async () => {
      setServerError(null);
      try {
        const spaceId = await createSpace({ name: name.trim(), kind, description, timezone });
        if (visibility === 'private') {
          toast('Space created. Invite your group next.');
          navigate(`/spaces/${spaceId}/members`, { replace: true });
          return;
        }
        // It exists either way, and starts private. If this step fails, that is
        // the safe one to be stuck on.
        try {
          await setSpaceVisibility(spaceId, 'public', school);
          toast('Space created. Anyone can find it now.');
          navigate(`/spaces/${spaceId}`, { replace: true });
        } catch (caught) {
          toast(`It’s made, but still private. ${messageOf(caught, 'Try again in its settings.')}`, 'error');
          navigate(`/spaces/${spaceId}/settings`, { replace: true });
        }
      } catch (caught) {
        setServerError(messageOf(caught, 'Could not create the space.'));
      }
    });
  }

  const isPublic = visibility === 'public';
  const about = (
    <TextAreaField
      label={isPublic ? 'What it’s about' : 'Description'}
      placeholder={isPublic ? 'Casual games, all levels' : 'What it’s for, where you usually meet'}
      hint={isPublic && 'Everyone can read this, so leave out where you meet.'}
      value={description}
      maxLength={SPACE_DESCRIPTION_MAX}
      onChange={(event) => setDescription(event.target.value)}
      error={errors.description}
      disabled={saving}
    />
  );

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-5 px-4 pt-2">
      <BackButton to={params.has('public') ? '/spaces?show=public' : '/spaces'} />
      <PageHeader title="New space" />

      <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
        <TextField
          label="Name"
          placeholder={isPublic ? 'Volleyball Tuesdays' : 'Calc 2 crew'}
          value={name}
          maxLength={SPACE_NAME_MAX}
          onChange={(event) => setName(event.target.value)}
          error={errors.name}
          disabled={saving}
          autoFocus
        />

        <fieldset disabled={saving} className="flex flex-col gap-4">
          <div>
            <p className="mb-2 text-sm text-muted">Who can join?</p>
            <SegmentedControl label="Who can join" options={WHO} value={visibility} onChange={setVisibility} />
            <p className="mt-2 text-sm text-muted">{VISIBILITIES.find((v) => v.id === visibility)?.description}</p>
          </div>
          {isPublic && <SchoolChoice value={school} onChange={setSchool} />}
          {isPublic && about}
        </fieldset>

        <SpaceKindPicker value={kind} onChange={setKind} disabled={saving} />

        <MoreOptions summary={`${timeZoneCity(timezone)} time`} open={Boolean(errors.description || errors.timezone)}>
          {!isPublic && about}
          <TimeZoneSelect
            value={timezone}
            onChange={setTimezone}
            hint="Meeting times in this space are shown in this zone."
            error={errors.timezone}
            disabled={saving}
          />
        </MoreOptions>

        {serverError && <Notice tone="error">{serverError}</Notice>}

        <Button type="submit" disabled={saving} className="w-full">
          {saving ? 'Creating…' : 'Create space'}
        </Button>
      </form>
    </main>
  );
}

// src/features/spaces/WhoCanJoin.tsx
import { messageOf } from '@/lib/supabaseErrors';
import { useBusyAction } from '@/lib/useBusyAction';
import { canInSpace, VISIBILITIES, type Visibility } from '@/domain/spaces';
import Icon from '@/components/Icon';
import { useConfirm } from '@/components/ConfirmDialog';
import { useToast } from '@/components/Toast';
import SchoolChoice from './SchoolChoice';
import { useSpace } from './SpaceLayout';
import { setSpaceVisibility } from './api';

/** Private or public, in a space's settings. The owner decides; everyone else can read which it is. */
export default function WhoCanJoin() {
  const { space, members, me, reload } = useSpace();
  const confirm = useConfirm();
  const toast = useToast();
  const { busy, run } = useBusyAction();
  const current = VISIBILITIES.find((v) => v.id === space.visibility)!;

  function save(visibility: Visibility, school: string | null, done: string) {
    void run(async () => {
      try {
        await setSpaceVisibility(space.id, visibility, school);
        await reload();
        toast(done);
      } catch (caught) {
        toast(messageOf(caught, 'Could not change who can join.'), 'error');
      }
    });
  }

  async function choose(next: Visibility) {
    if (next === space.visibility) return;
    if (next === 'private') return save('private', null, 'It’s private now. Everyone who’s in stays in.');
    // Said before it happens, because the people already here did not sign up for strangers.
    const ok = await confirm({
      title: `Make ${space.name} public?`,
      body:
        'Anyone can find it, read its description and join. New people see its members, events, polls, tasks, links and files.' +
        (members.length > 1 ? ' Everyone in it gets a notice, and their schedules are hidden until they turn them back on.' : ''),
      confirmLabel: 'Make public',
    });
    // The college it is for is the owner's, until they say otherwise.
    if (ok) save('public', space.school ?? me.profile.school, 'It’s public. Anyone can find it now.');
  }

  return (
    <section data-tour="who-can-join" className="flex flex-col gap-3">
      <h2 className="text-heading font-medium">Who can join</h2>
      {canInSpace({ role: me.role, membersCanInvite: space.membersCanInvite }, 'change_visibility') ? (
        <>
          <fieldset className="flex flex-col gap-2" disabled={busy}>
            <legend className="sr-only">Who can join this space</legend>
            {VISIBILITIES.map((option) => (
              <label key={option.id} className="flex cursor-pointer items-center gap-4 rounded-xl bg-surface px-4 py-3.5">
                <input
                  type="radio"
                  name="visibility"
                  checked={option.id === space.visibility}
                  onChange={() => void choose(option.id)}
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-medium">{option.label}</span>
                  <span className="block text-sm text-muted">{option.description}</span>
                </span>
                {option.id === 'private' && <Icon name="lock" className="h-5 w-5 shrink-0 text-muted" />}
              </label>
            ))}
          </fieldset>
          {space.visibility === 'public' && (
            <SchoolChoice
              value={space.school}
              onChange={(school) => school !== space.school && save('public', school, 'Saved.')}
            />
          )}
        </>
      ) : (
        <p className="text-base text-muted">
          This space is {current.label.toLowerCase()}. {current.description} Only the owner can change that.
        </p>
      )}
    </section>
  );
}

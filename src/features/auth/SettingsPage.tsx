// src/features/auth/SettingsPage.tsx
import { useState, type ReactNode } from 'react';
import { DEFAULT_SCHOOL_ID } from '@/domain/schools';
import { messageOf } from '@/lib/supabaseErrors';
import { useCoursework } from '@/features/coursework/api';
import IconPicker from '@/features/appIcon/IconPicker';
import ProfilePhoto from '@/features/profile/ProfilePhoto';
import { saveSchool } from '@/features/school/api';
import ThemePicker from '@/features/theme/ThemePicker';
import { useAuth } from './AuthProvider';
import { deleteAccount } from './deleteAccount';
import SchoolSelect from './SchoolSelect';
import Button from '@/components/Button';
import { inputClassName } from '@/components/Field';
import { Notice, PageHeader } from '@/components/Layout';
import NavRow from '@/components/NavRow';

export default function SettingsPage() {
  const { profile, patchProfile, signOut } = useAuth();
  const { data: coursework } = useCoursework();
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [schoolError, setSchoolError] = useState<string | null>(null);

  const username = profile?.username ?? '';
  const canDelete = typed.trim().toLowerCase() === username && !deleting;
  const selectedSchoolId = profile?.school ?? DEFAULT_SCHOOL_ID;

  /**
   * Optimistic: patch the cached profile first so the pick shows under the
   * finger, then write. On failure put the old value back and say so — the
   * alternative is a tap that appears to work and silently isn't there after
   * a reload.
   */
  async function chooseSchool(id: string) {
    if (!profile) return;

    const previous = profile.school;
    if (id === previous) return;

    setSchoolError(null);
    patchProfile({ school: id });

    try {
      await saveSchool(profile.id, id);
    } catch (caught) {
      patchProfile({ school: previous });
      setSchoolError(messageOf(caught, 'Could not save your school. Check your connection and try again.'));
    }
  }

  async function handleDelete() {
    setError(null);
    setDeleting(true);
    try {
      await deleteAccount();
      // deleteAccount clears the local session; AuthProvider's
      // onAuthStateChange drops `session`, and RequireAuth redirects to
      // /login on the next render. No manual navigate needed.
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'We could not delete your account.');
      setDeleting(false);
    }
  }

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 pt-2">
      <PageHeader title="Settings" />

      {profile && (
        <div className="flex items-center gap-4 rounded-2xl bg-surface p-5">
          <ProfilePhoto />
          <div className="min-w-0 flex-1">
            <p className="truncate text-heading font-medium">@{username}</p>
            {profile.displayName && <p className="truncate text-base text-muted">{profile.displayName}</p>}
          </div>
        </div>
      )}

      <Group>
        <NavRow to="/settings/notifications" label="Notifications" description="What we tell you about" />
        <NavRow to="/schedule/availability" label="Breaks and hours" description="Term dates, days off, busy times" />
        <NavRow to="/settings/customization" label="Your friend card" description="How you look on your friends’ list" />
        {coursework && <NavRow to="/coursework" label="Tests and due dates" description="From Omnivox" />}
      </Group>

      <section>
        <h2 className="text-heading font-medium">Your college</h2>
        <p className="mt-1 text-base text-muted">Fills in your term dates and days off. Friends can see it.</p>
        <SchoolSelect selectedId={selectedSchoolId} onChoose={(id) => void chooseSchool(id)} />
        {schoolError && <p className="mt-2 text-sm text-coral">{schoolError}</p>}
      </section>

      <ThemePicker />

      <IconPicker />

      <Group>
        <NavRow to="/privacy" label="Privacy Policy" />
        <NavRow to="/terms" label="Terms of Service" />
      </Group>

      <Button variant="secondary" onClick={() => void signOut()} className="w-full">
        Sign out
      </Button>

      {confirming ? (
        <section className="flex flex-col gap-4 rounded-2xl bg-surface p-5">
          <div>
            <h2 className="text-heading font-medium text-coral">Delete your account?</h2>
            <p className="mt-1 text-base text-muted">
              Your profile, your schedule and your friends are deleted for good. This can&rsquo;t be undone.
            </p>
          </div>
          <label className="text-sm text-muted">
            Type <span className="font-semibold text-ink">{username}</span> to confirm.
            <input
              type="text"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              disabled={deleting}
              aria-label={`Type ${username} to confirm account deletion`}
              className={`mt-1.5 ${inputClassName}`}
            />
          </label>
          {error && <Notice tone="error">{error}</Notice>}
          <div className="flex gap-2">
            <Button
              variant="secondary"
              disabled={deleting}
              onClick={() => {
                setConfirming(false);
                setTyped('');
                setError(null);
              }}
              className="flex-1"
            >
              Cancel
            </Button>
            <Button variant="danger" disabled={!canDelete} onClick={() => void handleDelete()} className="flex-1">
              {deleting ? 'Deleting…' : 'Delete forever'}
            </Button>
          </div>
        </section>
      ) : (
        <Button variant="ghost" size="sm" onClick={() => setConfirming(true)} className="-mt-3 text-coral">
          Delete my account
        </Button>
      )}
    </main>
  );
}

/** Rows that belong together, in one card. */
function Group({ children }: { children: ReactNode }) {
  return <div className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">{children}</div>;
}

// src/features/auth/SettingsPage.tsx
import { useState, type ReactNode } from 'react';
import { DEFAULT_SCHOOL_ID } from '@/domain/schools';
import { messageOf } from '@/lib/supabaseErrors';
import IconPicker from '@/features/appIcon/IconPicker';
import ProfilePhoto from '@/features/profile/ProfilePhoto';
import { saveSchool } from '@/features/school/api';
import ThemePicker from '@/features/theme/ThemePicker';
import ReplayTour from '@/features/tour/ReplayTour';
import { useAuth } from './AuthProvider';
import DeleteAccount from './DeleteAccountSection';
import SchoolSelect from './SchoolSelect';
import Button from '@/components/Button';
import { PageHeader } from '@/components/Layout';
import NavRow from '@/components/NavRow';

export default function SettingsPage() {
  const { profile, patchProfile, signOut } = useAuth();
  const [schoolError, setSchoolError] = useState<string | null>(null);

  const username = profile?.username ?? '';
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

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 pt-2">
      <PageHeader title="Settings" />

      {profile && (
        <div data-tour="me" className="flex items-center gap-4 rounded-2xl bg-surface p-5">
          <ProfilePhoto />
          <div className="min-w-0 flex-1">
            <p className="truncate text-heading font-medium">@{username}</p>
            {profile.displayName && <p className="truncate text-base text-muted">{profile.displayName}</p>}
          </div>
        </div>
      )}

      <Group tour="settings-pages">
        <NavRow to="/settings/notifications" label="Notifications" description="What we tell you about" />
        <NavRow to="/schedule/availability" label="Breaks and hours" description="Term dates, days off, busy times" />
        <NavRow to="/settings/customization" label="Your friend card" description="How you look on your friends’ list" />
      </Group>

      <section data-tour="college">
        <h2 className="text-heading font-medium">Your college</h2>
        <p className="mt-1 text-base text-muted">Fills in your term dates and days off. Friends can see it.</p>
        <SchoolSelect selectedId={selectedSchoolId} onChoose={(id) => void chooseSchool(id)} />
        {schoolError && <p className="mt-2 text-sm text-coral">{schoolError}</p>}
      </section>

      <ThemePicker />

      <IconPicker />

      <ReplayTour />

      <Group tour="fine-print">
        <NavRow to="/privacy" label="Privacy Policy" />
        <NavRow to="/terms" label="Terms of Service" />
      </Group>

      <Button data-tour="sign-out" variant="secondary" onClick={() => void signOut()} className="w-full">
        Sign out
      </Button>

      <DeleteAccount className="-mt-3" />
    </main>
  );
}

/** Rows that belong together, in one card. */
function Group({ children, tour }: { children: ReactNode; tour?: string }) {
  return <div data-tour={tour} className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">{children}</div>;
}

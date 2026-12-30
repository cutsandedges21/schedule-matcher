// src/features/auth/CustomizationPage.tsx
import { useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { canPickCosmetics } from '@/domain/beta';
import ProfileCard from '@/features/friends/ProfileCard';
import BackButton from '@/components/BackButton';
import { Notice, PageHeader, Section } from '@/components/Layout';
import BannerPicker from './BannerPicker';
import { useAuth } from './AuthProvider';

export default function CustomizationPage() {
  const { session, profile, patchProfile } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const saved = useRef(profile?.banner ?? null);
  const latest = useRef(saved.current);

  if (!profile) return null;

  // Private beta. The nav row on Settings is visible to everyone now, so
  // anyone can land here — testers get the real picker below, everyone else
  // gets a "coming soon" placeholder instead of a silent bounce back to
  // Settings. This is still only a UI gate, not enforcement — profiles_update
  // still permits the write. See domain/beta.ts.
  if (!canPickCosmetics(session?.user.email, session?.user.id)) {
    return (
      <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 pt-2">
        <BackButton to="/settings" />
        <PageHeader title="Your friend card" subtitle="Banners are coming soon." />

        {/* Their own card twice, so nobody has to imagine the difference. */}
        <Section title="You, right now">
          <ProfileCard profile={profile} />
        </Section>
        <Section title="What&rsquo;s coming">
          <ProfileCard profile={{ ...profile, banner: 'dusk' }} />
        </Section>
      </main>
    );
  }

  /**
   * Optimistic: patch the cached profile first so the card changes under the
   * finger, then write. On failure put the last saved banner back and say so —
   * the alternative is a tap that appears to work and silently isn't there
   * after a reload. Trying colours means several taps in a row, so a failure
   * that a later tap has already replaced is left alone.
   *
   * Banners are free today and this writes straight from the client through
   * `profiles_update`, which lets a student set any column on their own row.
   * When they move behind the paid Pass, `banner` has to stop being client
   * writable: revoke column-level update from `authenticated` and go through a
   * trigger or a security-definer setter that checks the Pass. See the header
   * of migration 0008. Nothing here is an entitlement check.
   */
  async function choose(banner: string | null) {
    if (!profile) return;

    latest.current = banner;
    setError(null);
    patchProfile({ banner });

    const { error: failed } = await supabase.from('profiles').update({ banner }).eq('id', profile.id);

    if (!failed) {
      saved.current = banner;
    } else if (latest.current === banner) {
      patchProfile({ banner: saved.current });
      setError('Could not save that. Check your connection and try again.');
    }
  }

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 pt-2">
      <BackButton to="/settings" />
      <PageHeader title="Your friend card" subtitle="What your friends see." />

      {/*
        The real thing, not a mock-up: the same ProfileCard the Friends page
        renders, fed the student's own profile. It updates as each swatch is
        tapped because `patchProfile` writes to the cached profile first, so
        the preview moves under the finger rather than after the round trip.

        No Compare button and no link — comparing your schedule with your own
        is not a thing, and a link out of the page you are editing is a trap.
      */}
      <ProfileCard profile={profile} />

      <BannerPicker selectedId={profile.banner} onChoose={(id) => void choose(id)} />
      {error && <Notice tone="error">{error}</Notice>}
    </main>
  );
}

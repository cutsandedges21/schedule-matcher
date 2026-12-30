// src/features/school/CollegePage.tsx
import { useState, type FormEvent } from 'react';
import type { Profile } from '@/domain/types';
import { useAuth } from '@/features/auth/AuthProvider';
import { useBusyAction } from '@/lib/useBusyAction';
import { useHandOver } from '@/lib/useHandOver';
import { messageOf } from '@/lib/supabaseErrors';
import Button from '@/components/Button';
import { PageHeader } from '@/components/Layout';
import CollegeButtons from './CollegeButtons';
import { collegeNotListed } from './collegeAsk';
import { saveSchool } from './api';

/** Stands in for whatever screen was opened, which then shows as if nothing happened. */
export default function CollegePage({ profile, onNotListed }: { profile: Profile; onNotListed: () => void }) {
  const { patchProfile } = useAuth();
  const { busy, run } = useBusyAction();
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const page = useHandOver<HTMLElement>();

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!picked) {
      setError('Pick your college to continue.');
      return;
    }
    void run(async () => {
      setError(null);
      try {
        await saveSchool(profile.id, picked);
        patchProfile({ school: picked });
      } catch (caught) {
        setError(messageOf(caught, 'Could not save your college. Try again.'));
      }
    });
  }

  function notListed() {
    collegeNotListed(profile.id);
    onNotListed();
  }

  return (
    <main
      ref={page}
      className="mx-auto flex min-h-dvh max-w-md flex-col px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(2.5rem,env(safe-area-inset-top))]"
    >
      <PageHeader title="Which college are you at?" subtitle="Adds your term dates and days off. Friends can see it." />

      <form onSubmit={handleSubmit} className="mt-4 flex flex-1 flex-col">
        <CollegeButtons
          picked={picked}
          onPick={(id) => {
            setPicked(id);
            setError(null);
          }}
        />
        {error && <p role="alert" className="mt-3 text-base text-coral">{error}</p>}

        <div className="mt-auto flex flex-col gap-1 pt-8">
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? 'Saving…' : 'Continue'}
          </Button>
          <Button variant="ghost" disabled={busy} onClick={notListed} className="w-full">
            My college isn&rsquo;t here
          </Button>
        </div>
      </form>
    </main>
  );
}

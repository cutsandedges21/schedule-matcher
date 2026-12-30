// src/features/auth/StillInPage.tsx
import type { Session } from '@supabase/supabase-js';
import type { Profile } from '@/domain/types';
import { supabase } from '@/lib/supabase';
import { stopAskingWho } from '@/lib/staySignedIn';
import { useHandOver } from '@/lib/useHandOver';
import Avatar from '@/components/Avatar';
import Button from '@/components/Button';
import { PageHeader } from '@/components/Layout';

/** The first screen of a copy that came in with a code: see staySignedIn.ts for why it asks. */
export default function StillInPage({ session, profile, onDone }: { session: Session; profile: Profile | null; onDone: () => void }) {
  const page = useHandOver<HTMLElement>();
  const name = profile ? `@${profile.username}` : session.user.email;

  function done() {
    stopAskingWho();
    onDone();
  }

  async function someoneElse() {
    // This copy only: the account stays signed in everywhere else.
    await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    done();
  }

  return (
    <main
      ref={page}
      className="mx-auto flex min-h-dvh max-w-md flex-col px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(2.5rem,env(safe-area-inset-top))]"
    >
      <PageHeader title="You’re still signed in" subtitle="You can delete the old app now." />
      <div className="flex flex-1 flex-col items-center justify-center gap-4">
        {profile && <Avatar username={profile.username} size="xl" />}
        <p className="max-w-full break-words text-center text-heading font-medium">{name}</p>
      </div>
      <div className="flex flex-col gap-1">
        <Button onClick={done} className="w-full">
          Continue
        </Button>
        <Button variant="ghost" onClick={() => void someoneElse()} className="w-full">
          That&rsquo;s not me
        </Button>
      </div>
    </main>
  );
}

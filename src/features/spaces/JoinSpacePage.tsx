// src/features/spaces/JoinSpacePage.tsx
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAsyncData } from '@/lib/useAsyncData';
import { messageOf } from '@/lib/supabaseErrors';
import { useBusyAction } from '@/lib/useBusyAction';
import { inviteStatusMessage, spaceKindLabel } from '@/domain/spaces';
import { useAuth } from '@/features/auth/AuthProvider';
import GoogleSignIn from '@/features/auth/GoogleSignIn';
import Button, { buttonClassName } from '@/components/Button';
import Spinner from '@/components/Spinner';
import Face from '@/components/Face';
import { Notice, PageHeader } from '@/components/Layout';
import { useToast } from '@/components/Toast';
import { joinWithCode, previewInvite } from './api';
import { spaceColor } from './spaceColor';

/**
 * Where an invite link lands. Signed out it shows the space first, with the way
 * in under it. RequireAuth remembers the path, so they are back here after
 * Google and onboarding, and join with one tap.
 */
export default function JoinSpacePage() {
  const { code = '' } = useParams<{ code: string }>();
  const { session } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const preview = useAsyncData(() => previewInvite(code), [code, session?.user.id], 'Could not check that invite link.');
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useBusyAction();

  function join() {
    void run(async () => {
      setError(null);
      try {
        const spaceId = await joinWithCode(code);
        toast(`Welcome to ${preview.data?.name ?? 'the space'}.`);
        navigate(`/spaces/${spaceId}`, { replace: true });
      } catch (caught) {
        setError(messageOf(caught, 'Could not join with that link.'));
      }
    });
  }

  if (preview.loading) return <Spinner label="Checking that link" />;

  const data = preview.data;
  const works = data && (data.status === 'valid' || data.status === 'member') ? data : null;
  const palette = spaceColor(works?.spaceId ?? code);
  // No answer is not a bad link, and signing in is how they get to try again.
  const unknown = !session && !data;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-3 p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))]">
      {preview.error && !unknown && <Notice tone="error">{preview.error}</Notice>}

      {unknown ? (
        <>
          <section className={`flex flex-1 flex-col justify-between gap-10 rounded-3xl p-6 ${palette.block} ${palette.text}`}>
            <Face mood="awake" />
            <div>
              <p className="text-lg">You&rsquo;re invited to</p>
              <h1 className="mt-1 text-[3.25rem] font-medium leading-[0.98] tracking-[-0.03em]">A space</h1>
              <p className="mt-3 text-lg leading-snug">Sign in to see which one.</p>
            </div>
          </section>
          <GoogleSignIn />
        </>
      ) : works ? (
        <>
          <section className={`flex flex-1 flex-col justify-between gap-10 rounded-3xl p-6 ${palette.block} ${palette.text}`}>
            <Face mood="awake" />
            <div>
              <p className="text-lg">{works.status === 'member' ? 'You’re already in' : 'You’re invited to'}</p>
              <h1 className="mt-1 break-words text-[3.25rem] font-medium leading-[0.98] tracking-[-0.03em]">{works.name}</h1>
              {works.description && <p className="mt-3 text-lg leading-snug">{works.description}</p>}
              <p className="mt-3 text-base">
                {spaceKindLabel(works.kind ?? 'group')}, {works.memberCount} {works.memberCount === 1 ? 'person' : 'people'}
              </p>
            </div>
          </section>

          {works.status === 'valid' ? (
            <>
              {/* The one thing worth knowing before you say yes. */}
              <p className="px-2 py-2 text-base text-muted">
                {works.visibility === 'public' ? (
                  <>
                    This one is public, so <span className="text-ink">your schedule stays hidden</span> until you turn it on.
                  </>
                ) : (
                  <>
                    They&rsquo;ll see <span className="text-ink">when you&rsquo;re busy</span>, not what you&rsquo;re doing. You can change
                    that in the space&rsquo;s settings.
                  </>
                )}
              </p>
              {error && <Notice tone="error">{error}</Notice>}
              {session ? (
                <>
                  <Button onClick={join} disabled={busy} className="w-full">
                    {busy ? 'Joining…' : 'Join'}
                  </Button>
                  <Link to="/spaces" className={buttonClassName('ghost')}>
                    Not now
                  </Link>
                </>
              ) : (
                <GoogleSignIn />
              )}
            </>
          ) : (
            <Link to={`/spaces/${works.spaceId}`} className={buttonClassName('primary', 'w-full')}>
              Open it
            </Link>
          )}
        </>
      ) : (
        <div className="flex flex-1 flex-col justify-center gap-6">
          {data && <PageHeader title="This link doesn’t work" subtitle={inviteStatusMessage(data.status)} />}
          <Link to="/spaces" className={buttonClassName('primary')}>
            {session ? 'Your spaces' : 'Open Schedule Matcher'}
          </Link>
        </div>
      )}
    </main>
  );
}

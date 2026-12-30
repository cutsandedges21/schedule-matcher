// src/features/spaces/JoinSpacePage.tsx
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAsyncData } from '@/lib/useAsyncData';
import { messageOf } from '@/lib/supabaseErrors';
import { useBusyAction } from '@/lib/useBusyAction';
import { inviteStatusMessage, spaceKindLabel } from '@/domain/spaces';
import Button, { buttonClassName } from '@/components/Button';
import Spinner from '@/components/Spinner';
import Face from '@/components/Face';
import { Notice, PageHeader } from '@/components/Layout';
import { useToast } from '@/components/Toast';
import { joinWithCode, previewInvite } from './api';
import { spaceColor } from './spaceColor';

/**
 * Where an invite link lands. Signed-out students arrive here after sign-in
 * and onboarding — RequireAuth remembers the path across the OAuth round trip,
 * the same way it does for /invite/:username.
 */
export default function JoinSpacePage() {
  const { code = '' } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const preview = useAsyncData(() => previewInvite(code), [code], 'Could not check that invite link.');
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

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-3 p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))]">
      {preview.error && <Notice tone="error">{preview.error}</Notice>}

      {works ? (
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
              <Button onClick={join} disabled={busy} className="w-full">
                {busy ? 'Joining…' : 'Join'}
              </Button>
              <Link to="/spaces" className={buttonClassName('ghost')}>
                Not now
              </Link>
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
            Your spaces
          </Link>
        </div>
      )}
    </main>
  );
}

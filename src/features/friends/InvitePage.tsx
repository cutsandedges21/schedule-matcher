// src/features/friends/InvitePage.tsx
import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import GoogleSignIn from '@/features/auth/GoogleSignIn';
import { useNotifications } from '@/features/notifications/NotificationsProvider';
import { findProfileByUsername, acceptInvite } from './useFriends';
import Spinner from '@/components/Spinner';
import { CLASS_COLORS, colorForClass } from '@/domain/color';
import { usernameSchema } from '@/domain/schema';
import Avatar from '@/components/Avatar';
import { invitePhoto } from '@/features/profile/photos';
import Button, { buttonClassName } from '@/components/Button';
import Face from '@/components/Face';
import { PageHeader } from '@/components/Layout';
import type { Profile } from '@/domain/types';

/**
 * Where a student's own link and code land. Signed out it says who it is from,
 * with the way in under it, and RequireAuth brings them back here afterwards.
 *
 * Signed out the name is the one in the address, and all that is asked for is
 * the photo they added. The privacy policy (7.2, 7.3) keeps the rest of a
 * profile for signed-in students.
 */
export default function InvitePage() {
  const { username } = useParams<{ username: string }>();
  const { session, profile } = useAuth();
  const { refresh: refreshBadge } = useNotifications();
  const [target, setTarget] = useState<Pick<Profile, 'username'> | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'accepted' | 'error'>('loading');
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    async function run() {
      if (!session) {
        const named = usernameSchema.safeParse(username);
        if (named.success) {
          setTarget({ username: named.data });
          // Not waited for: initials are there first, and stay if this fails.
          invitePhoto(named.data).then(setPhoto, () => {});
        } else setMessage('No student with that username.');
        setStatus(named.success ? 'ready' : 'error');
        return;
      }
      try {
        const found = await findProfileByUsername(username!);
        if (!found) {
          setMessage('No student with that username.');
          setStatus('error');
          return;
        }
        if (found.id === session?.user.id) {
          setMessage('That is your own invite link.');
          setStatus('error');
          return;
        }
        setTarget(found);
        setStatus('ready');
      } catch (caught) {
        setMessage(caught instanceof Error ? caught.message : 'Could not check that invite link.');
        setStatus('error');
      }
    }
    void run();
  }, [username, session?.user.id]);

  async function handleAccept() {
    try {
      await acceptInvite(username!);
      void refreshBadge();
      setStatus('accepted');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not use that invite link.');
      setStatus('error');
    }
  }

  if (status === 'loading') return <Spinner label="Checking that link" />;

  const palette = target ? (CLASS_COLORS[colorForClass(target.username)] ?? CLASS_COLORS.indigo) : null;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-3 p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))]">
      {status === 'error' || !target || !palette ? (
        <div className="flex flex-1 flex-col justify-center">
          <PageHeader title="That didn’t work" subtitle={message} />
        </div>
      ) : (
        <section className={`flex flex-1 flex-col justify-between gap-6 rounded-3xl p-6 ${palette.block} ${palette.text}`}>
          <Face mood="awake" />
          <Avatar username={target.username} preview={photo} size="hero" onCard />
          <div>
            <p className="text-lg">{status === 'accepted' ? 'You’re now friends with' : 'Be friends with'}</p>
            <h1 className="mt-1 break-words text-[3.25rem] font-medium leading-[0.98] tracking-[-0.03em]">@{target.username}</h1>
            <p className="mt-3 text-lg leading-snug">
              {status === 'accepted' ? 'Now see when you’re both free.' : 'You’ll see each other’s class schedules, and when you’re both free.'}
            </p>
          </div>
        </section>
      )}

      {status === 'ready' && !session && <GoogleSignIn />}
      {status === 'ready' && session && (
        <Button onClick={() => void handleAccept()} className="w-full">
          Add friend
        </Button>
      )}
      {status === 'accepted' && target && (
        <Link to={`/compare/${target.username}`} className={buttonClassName('primary')}>
          Who&rsquo;s free?
        </Link>
      )}
      {(session || status === 'error') && (
        <Link to="/friends" className={buttonClassName('ghost')}>
          {profile ? 'Your friends' : 'Continue'}
        </Link>
      )}
    </main>
  );
}

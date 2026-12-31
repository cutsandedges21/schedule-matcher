// src/features/notifications/PushOffer.tsx
import { useEffect } from 'react';
import { useAuth } from '@/features/auth/AuthProvider';
import { useConfirm } from '@/components/ConfirmDialog';
import { useToast } from '@/components/Toast';
import { detectInstallPlatform } from '@/domain/platform';
import { isStandalone } from '@/lib/installPrompt';
import { pretending } from '@/lib/pretend';
import { enablePush, getPushState, pushAsked, setPushAsked } from '@/lib/push';
import { messageOf } from '@/lib/supabaseErrors';

const LATER = 'You can turn them on any time in Settings.';

/**
 * Offers notifications once per student and device, like Land does after
 * pairing, and never again: Settings has the switch. `ready` is when there is
 * somebody to hear from. Phones and the installed app only, since a computer is
 * often the school's.
 */
export default function PushOffer({ ready }: { ready: boolean }) {
  const { session } = useAuth();
  const userId = session?.user.id;
  const confirm = useConfirm();
  const toast = useToast();

  useEffect(() => {
    // Never in the tutorial: it is asked once, and this is not the moment.
    if (!ready || !userId || pretending() || pushAsked(userId)) return;
    if (detectInstallPlatform(navigator.userAgent) === null && !isStandalone()) return;
    let cancelled = false;

    async function offer(student: string) {
      if ((await getPushState(student)) !== 'off' || cancelled) return;
      // On showing it, not on the answer: closing the app is an answer too.
      setPushAsked(student);
      const yes = await confirm({
        title: 'Turn on notifications?',
        body: 'Friend requests, plans, polls and tasks reach you, even when the app is closed.',
        confirmLabel: 'Turn on',
        cancelLabel: 'Not now',
      });
      if (!yes) return toast(LATER);
      try {
        const state = await enablePush(student);
        toast(state === 'on' ? 'Notifications are on.' : LATER);
      } catch (caught) {
        toast(messageOf(caught, 'Could not turn on notifications. Try again in Settings.'), 'error');
      }
    }

    offer(userId).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [ready, userId, confirm, toast]);

  return null;
}

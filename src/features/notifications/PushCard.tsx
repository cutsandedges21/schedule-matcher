// src/features/notifications/PushCard.tsx
import { useEffect, useState } from 'react';
import { useAuth } from '@/features/auth/AuthProvider';
import { disablePush, enablePush, getPushState, isAppleTouch, type PushState } from '@/lib/push';
import { useBusyAction } from '@/lib/useBusyAction';
import { messageOf } from '@/lib/supabaseErrors';
import Button from '@/components/Button';
import { Card } from '@/components/Layout';
import { useToast } from '@/components/Toast';

const TEXT: Record<Exclude<PushState, 'unavailable'>, string> = {
  unsupported: 'This browser can’t show notifications.',
  'needs-install': 'On iPhone, add Schedule Matcher to your home screen and open it from there. Then you can turn these on.',
  blocked: 'Notifications are blocked for Schedule Matcher. Allow them in your browser’s settings for this site, then come back.',
  off: 'Friend requests, plans, polls and tasks on this device, even when the app is closed.',
  on: 'Notifications reach this device, even when the app is closed.',
};
/** An iPhone keeps this in its own Settings and never asks twice. */
const BLOCKED_ON_APPLE = 'Notifications are blocked. Open the Settings app, then Notifications, and allow them for Schedule Matcher.';
const TOO_OLD_ON_APPLE = 'Notifications need iOS 16.4 or later. Update to turn them on.';

function textFor(state: Exclude<PushState, 'unavailable'>): string {
  if (state === 'blocked' && isAppleTouch()) return BLOCKED_ON_APPLE;
  if (state === 'unsupported' && isAppleTouch()) return TOO_OLD_ON_APPLE;
  return TEXT[state];
}

/** The switch for this browser, on the notification settings page. */
export default function PushCard() {
  const { session } = useAuth();
  const userId = session?.user.id ?? '';
  /** Null until the browser has answered. */
  const [state, setState] = useState<PushState | null>(null);
  const { busy, run } = useBusyAction();
  const toast = useToast();

  useEffect(() => {
    let cancelled = false;
    const check = () => {
      if (document.visibilityState !== 'visible') return;
      getPushState(userId).then(
        (next) => !cancelled && setState(next),
        () => !cancelled && setState('unavailable')
      );
    };
    check();
    // They may be back from the phone's settings, where we sent them.
    document.addEventListener('visibilitychange', check);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', check);
    };
  }, [userId]);

  if (state === null || state === 'unavailable') return null;

  function turn(on: boolean) {
    void run(async () => {
      try {
        if (on) {
          const next = await enablePush(userId);
          setState(next);
          if (next === 'on') toast('Notifications are on for this device.');
        } else {
          await disablePush(userId);
          setState('off');
        }
      } catch (caught) {
        toast(messageOf(caught, 'Could not change notifications. Try again.'), 'error');
      }
    });
  }

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <p className="text-lg font-medium">This device</p>
        <p className="mt-1 text-base text-muted">{textFor(state)}</p>
      </div>
      {(state === 'off' || state === 'on') && (
        <Button variant={state === 'off' ? 'primary' : 'secondary'} size="sm" disabled={busy} onClick={() => turn(state === 'off')}>
          {state === 'off' ? 'Turn on' : 'Turn off here'}
        </Button>
      )}
    </Card>
  );
}

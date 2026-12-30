// src/features/notifications/PushCard.tsx
import { useEffect, useState } from 'react';
import { disablePush, enablePush, getPushState, type PushState } from '@/lib/push';
import { useBusyAction } from '@/lib/useBusyAction';
import { messageOf } from '@/lib/supabaseErrors';
import Button from '@/components/Button';
import { Card } from '@/components/Layout';
import { useToast } from '@/components/Toast';

const DISMISSED_KEY = 'sm:push-prompt-dismissed';

function readDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

/** Null until the browser has answered. */
export function usePushState() {
  const [state, setState] = useState<PushState | null>(null);
  useEffect(() => {
    let cancelled = false;
    getPushState().then(
      (next) => !cancelled && setState(next),
      () => !cancelled && setState('unavailable')
    );
    return () => {
      cancelled = true;
    };
  }, []);
  return [state, setState] as const;
}

const TEXT: Record<Exclude<PushState, 'unavailable'>, string> = {
  'needs-install': 'On iPhone, add Schedule Matcher to your home screen and open it from there. Then you can turn these on.',
  blocked: 'Notifications are blocked for this site. Allow them in your browser or phone settings, then come back.',
  off: 'Invites, changes and reminders on your phone, even when the app is closed.',
  on: 'Invites, changes and reminders reach this device.',
};

/** `prompt` is the Home version: only while there is something to turn on, and it can be dismissed for good. */
export default function PushCard({ prompt = false }: { prompt?: boolean }) {
  const [state, setState] = usePushState();
  const [dismissed, setDismissed] = useState(readDismissed);
  const { busy, run } = useBusyAction();
  const toast = useToast();

  if (state === null || state === 'unavailable') return null;
  if (prompt && (state !== 'off' || dismissed)) return null;

  function turn(on: boolean) {
    void run(async () => {
      try {
        if (on) {
          const next = await enablePush();
          setState(next);
          if (next === 'on') toast('Notifications are on for this device.');
        } else {
          await disablePush();
          setState('off');
        }
      } catch (caught) {
        toast(messageOf(caught, 'Could not change notifications. Try again.'), 'error');
      }
    });
  }

  function dismiss() {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISSED_KEY, '1');
    } catch {
      /* it comes back next time */
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <p className="text-lg font-medium">{prompt ? 'Don’t miss your group’s plans' : 'This device'}</p>
        <p className="mt-1 text-base text-muted">{TEXT[state]}</p>
      </div>
      {(state === 'off' || state === 'on') && (
        <div className="flex gap-2">
          <Button variant={state === 'off' ? 'primary' : 'secondary'} size="sm" className="flex-1" disabled={busy} onClick={() => turn(state === 'off')}>
            {state === 'off' ? 'Turn on' : 'Turn off here'}
          </Button>
          {prompt && (
            <Button variant="ghost" size="sm" disabled={busy} onClick={dismiss}>
              Not now
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}

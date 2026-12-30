// src/features/spaces/ShareAsk.tsx
import { useState } from 'react';
import { messageOf } from '@/lib/supabaseErrors';
import { useBusyAction } from '@/lib/useBusyAction';
import Button from '@/components/Button';
import { Card } from '@/components/Layout';
import { useToast } from '@/components/Toast';
import { useSpace } from './SpaceLayout';
import { updateMyMembership } from './api';

const keyFor = (spaceId: string) => `sm:share-ask:${spaceId}`;

/** Storage throws in some private windows; the card then just comes back next time. */
function wasDismissed(spaceId: string): boolean {
  try {
    return localStorage.getItem(keyFor(spaceId)) === '1';
  } catch {
    return false;
  }
}

/**
 * Your schedule starts hidden in a public space (0023), and a group of hidden
 * schedules cannot find a time. So it asks, once, where the answer matters.
 */
export default function ShareAsk() {
  const { space, me, reload } = useSpace();
  const toast = useToast();
  const { busy, run } = useBusyAction();
  const [dismissed, setDismissed] = useState(() => wasDismissed(space.id));

  if (space.visibility !== 'public' || me.shareLevel !== 'hidden' || dismissed) return null;

  function show() {
    void run(async () => {
      try {
        await updateMyMembership(space.id, me.userId, { shareLevel: 'busy' });
        await reload();
        toast('They can see when you’re free now.');
      } catch (caught) {
        toast(messageOf(caught, 'Could not change your sharing.'), 'error');
      }
    });
  }

  function dismiss() {
    setDismissed(true);
    try {
      localStorage.setItem(keyFor(space.id), '1');
    } catch {
      /* see wasDismissed */
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <p className="text-lg font-medium">Show them when you’re free?</p>
        <p className="mt-1 text-base text-muted">
          Your schedule is hidden here. Turn it on and they see when you’re busy, never your classes.
        </p>
      </div>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" className="flex-1" disabled={busy} onClick={show}>
          Show them
        </Button>
        <Button size="sm" variant="ghost" className="flex-1" disabled={busy} onClick={dismiss}>
          Keep it hidden
        </Button>
      </div>
    </Card>
  );
}

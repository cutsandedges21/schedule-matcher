// src/features/school/SchoolPrompt.tsx
import { useState } from 'react';
import { useAuth } from '@/features/auth/AuthProvider';
import { useBusyAction } from '@/lib/useBusyAction';
import { messageOf } from '@/lib/supabaseErrors';
import { PICKABLE_SCHOOLS } from '@/domain/schools';
import Button from '@/components/Button';
import { Card } from '@/components/Layout';
import { useToast } from '@/components/Toast';
import { saveSchool } from './api';

const DISMISSED_KEY = 'sm:school-prompt-dismissed';

/** Storage throws in some private windows; the card then just comes back next time. */
function readDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Asks students who signed up before onboarding did. Without a college there
 * are no term dates, and their classes look busy straight through every break.
 */
export default function SchoolPrompt() {
  const { profile, patchProfile } = useAuth();
  const toast = useToast();
  const { busy, run } = useBusyAction();
  const [dismissed, setDismissed] = useState(readDismissed);

  if (!profile || profile.school || dismissed) return null;

  function choose(id: string, name: string) {
    void run(async () => {
      try {
        await saveSchool(profile!.id, id);
        patchProfile({ school: id });
        toast(`${name} term dates added.`);
      } catch (caught) {
        toast(messageOf(caught, 'Could not save your school.'), 'error');
      }
    });
  }

  function dismiss() {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISSED_KEY, '1');
    } catch {
      /* see readDismissed */
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <p className="text-lg font-medium">Which college are you at?</p>
        <p className="mt-1 text-base text-muted">So breaks and days off stop showing as busy. Friends can see it.</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {PICKABLE_SCHOOLS.map((school) => (
          <Button key={school.id} variant="secondary" disabled={busy} onClick={() => choose(school.id, school.name)}>
            {school.name.replace(' College', '')}
          </Button>
        ))}
      </div>
      <Button variant="ghost" size="sm" className="-my-1" disabled={busy} onClick={dismiss}>
        Neither
      </Button>
    </Card>
  );
}

// src/features/legal/PolicyNotice.tsx
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import Button, { buttonClassName } from '@/components/Button';
import { Card } from '@/components/Layout';

/**
 * Clause 14.2 of the privacy policy promises this: a change that matters is
 * announced inside the app before it takes effect. For the next one, change the
 * words and both constants, and everyone sees the card again.
 *
 * Accounts made after `BEFORE` signed up under the new wording and are not
 * asked. It sits a little after the release, so that nobody who joined in
 * between is missed.
 */
const VERSION = '2026-12-31';
const BEFORE = Date.parse('2027-01-15');
const KEY = 'sm:policy-notice';

/** Storage throws in some private windows; the card then just comes back next time. */
function wasSeen(): boolean {
  try {
    return localStorage.getItem(KEY) === VERSION;
  } catch {
    return false;
  }
}

export default function PolicyNotice() {
  const { session } = useAuth();
  const [seen, setSeen] = useState(wasSeen);

  if (seen || !session || Date.parse(session.user.created_at) >= BEFORE) return null;

  function dismiss() {
    setSeen(true);
    try {
      localStorage.setItem(KEY, VERSION);
    } catch {
      /* see wasSeen */
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <p className="text-lg font-medium">The privacy policy and the terms changed</p>
        <p className="mt-1 text-base text-muted">
          Spaces can hold files now. Everyone in the space can open them, so upload only what you may share.
        </p>
        <p className="mt-2 text-base text-muted">
          A screenshot of your schedule is read on your own device. It is no longer sent to Google.
        </p>
        <p className="mt-2 text-base text-muted">
          Supabase stores the data, in the United States, and is responsible for the security of its servers. As far as
          the law allows, Schedule Matcher is not liable for a breach there.
        </p>
        <p className="mt-2 text-base text-muted">
          Local businesses can pay to be suggested when your group picks a time. They get totals, never names.
        </p>
      </div>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" className="flex-1" onClick={dismiss}>
          OK
        </Button>
        <Link to="/privacy" className={buttonClassName('ghost', 'flex-1', 'sm')}>
          Policy
        </Link>
        <Link to="/terms" className={buttonClassName('ghost', 'flex-1', 'sm')}>
          Terms
        </Link>
      </div>
    </Card>
  );
}

// src/features/coursework/UpdateCard.tsx
import { Link } from 'react-router-dom';
import { buttonClassName } from '@/components/Button';
import { Card } from '@/components/Layout';

/** Counts down to the next update, and offers one at any time. At 0 it asks for it. */
export default function UpdateCard({ daysLeft }: { daysLeft: number }) {
  const isTime = daysLeft === 0;
  return (
    <Card tour="omnivox-update" className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="text-base font-medium">{isTime ? 'Time to check Omnivox again' : `Check again in ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}`}</p>
        <p className="mt-0.5 text-sm text-muted">{isTime ? 'Log in to see if anything changed.' : 'Or log in now to see if anything changed.'}</p>
      </div>
      <Link to="/coursework/connect" className={buttonClassName(isTime ? 'primary' : 'secondary', 'shrink-0', 'sm')}>
        Update now
      </Link>
    </Card>
  );
}

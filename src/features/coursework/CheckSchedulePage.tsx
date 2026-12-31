// src/features/coursework/CheckSchedulePage.tsx
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import NotFoundPage from '@/features/error/NotFoundPage';
import { saveSchedule, useSchedule } from '@/features/schedule/useSchedule';
import ReviewForm from '@/features/upload/ReviewForm';
import { termName, toCheck, type FoundSchedule } from '@/domain/omnivoxSchedule';
import type { ClassMeeting, ExtractedClass } from '@/domain/types';
import { messageOf } from '@/lib/supabaseErrors';
import BackButton from '@/components/BackButton';
import Button from '@/components/Button';
import { Notice, PageHeader } from '@/components/Layout';
import Spinner from '@/components/Spinner';
import { scheduleChecked, useCoursework } from './api';

/**
 * The classes Omnivox has, to look over before they become the schedule. Saving
 * replaces the whole schedule, so that never happens without the student.
 */
export default function CheckSchedulePage() {
  const { session } = useAuth();
  const mine = useSchedule(session?.user.id);
  const { data, loading } = useCoursework();

  if (loading || mine.loading) return <Spinner label="Loading your classes" />;
  if (!data) return <NotFoundPage />;
  // Checked already, on this phone or another.
  if (!data.schedule) return <Navigate to="/schedule" replace />;
  // Without their own classes we would leave out what they added by hand.
  if (mine.error) {
    return (
      <main className="mx-auto max-w-2xl p-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <BackButton to="/schedule" />
        <Notice tone="error" className="mt-5">
          {mine.error}
        </Notice>
      </main>
    );
  }
  return <Check found={data.schedule} mine={mine.classes} />;
}

function Check({ found, mine }: { found: FoundSchedule; mine: readonly ClassMeeting[] }) {
  const [classes, setClasses] = useState(() => toCheck(found, mine));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  async function finish(work: () => Promise<void>, failed: string) {
    setSaving(true);
    setError(null);
    try {
      await work();
      // Straight to the classes, even on a break: what was just saved must not look lost.
      navigate('/schedule', { replace: true, state: { showClasses: true } });
    } catch (caught) {
      setError(messageOf(caught, failed));
      setSaving(false);
    }
  }
  const save = (next: ExtractedClass[]) =>
    finish(async () => {
      await saveSchedule(next);
      // Saved is what counts. Asked again next time at worst.
      await scheduleChecked().catch(() => {});
    }, 'Could not save your schedule. Nothing was changed.');

  return (
    <main className="mx-auto max-w-2xl p-4 pt-[max(1rem,env(safe-area-inset-top))]">
      <BackButton to="/schedule" />
      <div className="mt-5">
        <PageHeader title="Check your classes" subtitle={`${termName(found.term)}, from Omnivox. Fix anything that looks wrong, then save.`} />
      </div>
      {error && (
        <Notice tone="error" className="mt-4">
          {error}
        </Notice>
      )}
      {mine.length > 0 && (
        <div className="mt-4 flex flex-col gap-2">
          <p className="text-base text-muted">Saving replaces the schedule you have now. Classes you added yourself are still here.</p>
          <Button variant="secondary" size="sm" disabled={saving} onClick={() => void finish(scheduleChecked, 'Could not save that. Try again.')} className="self-start">
            Keep the one I have
          </Button>
        </div>
      )}
      <div className="mt-6">
        <ReviewForm
          value={classes}
          onChange={setClasses}
          warnings={
            found.missed > 0 ? [`${found.missed === 1 ? 'One class time' : `${found.missed} class times`} in Omnivox could not be read. Compare this with Omnivox and add what is missing.`] : []
          }
          saving={saving}
          onSave={(next) => void save(next)}
        />
      </div>
    </main>
  );
}

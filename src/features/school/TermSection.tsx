// src/features/school/TermSection.tsx
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import { nowMs } from '@/lib/pretend';
import { useAsyncData } from '@/lib/useAsyncData';
import { useBusyAction } from '@/lib/useBusyAction';
import { messageOf } from '@/lib/supabaseErrors';
import { schoolById } from '@/domain/schools';
import { currentOrNextTerm, formatRun, groupClassDays, type TermSettings } from '@/domain/schoolCalendar';
import { addDays, TIME_ZONE, formatDateKey, isDateKey, todayIn, type DateKey } from '@/domain/zonedTime';
import Button from '@/components/Button';
import { CheckboxField, TextField } from '@/components/Field';
import { Card, Notice, Section } from '@/components/Layout';
import Spinner from '@/components/Spinner';
import { useToast } from '@/components/Toast';
import { getTermSettings, listMyClassDays, listSchoolTerms, saveTermSettings } from './api';

export async function loadTerm(userId: string, schoolId: string | null, today: DateKey) {
  const [settings, terms, days] = await Promise.all([
    getTermSettings(userId),
    schoolId ? listSchoolTerms(schoolId) : Promise.resolve([]),
    listMyClassDays(today, addDays(today, 180)),
  ]);
  return { settings, term: currentOrNextTerm(terms, today), runs: groupClassDays(days) };
}

/**
 * When classes are actually on. Picking a college fills in the term and its
 * days off; a student can still set their own dates, or flip the break switch.
 * Outside those dates their classes stop counting as busy.
 */
export default function TermSection() {
  const { session, profile } = useAuth();
  const userId = session?.user.id ?? '';
  const schoolId = profile?.school ?? null;
  const toast = useToast();
  const { busy, run } = useBusyAction();
  const today = todayIn(TIME_ZONE, nowMs());

  const data = useAsyncData(
    () => loadTerm(userId, schoolId, today),
    [userId, schoolId, today],
    'Could not load your term dates.',
    `calendar:term:${schoolId}:${today}`
  );

  /** Only what has been typed and not saved. The rest is whatever the server says. */
  const [typed, setTyped] = useState<{ firstDay?: string; lastDay?: string; backOn?: string }>({});

  if (data.loading && !data.data) return <Spinner inline label="Loading your term" />;
  if (!data.data) return <Notice tone="warning">{data.error}</Notice>;

  const { settings, term, runs } = data.data;
  const custom = settings.firstDay !== null;
  const onBreak = settings.backOn !== null && settings.backOn > today;
  const savedFirst = settings.firstDay ?? term?.firstDay ?? '';
  const savedLast = settings.lastDay ?? term?.lastDay ?? '';
  const firstDay = typed.firstDay ?? savedFirst;
  const lastDay = typed.lastDay ?? savedLast;
  const backOn = typed.backOn ?? settings.backOn ?? '';
  const changed = firstDay !== savedFirst || lastDay !== savedLast;

  function save(next: TermSettings, message: string) {
    void run(async () => {
      try {
        await saveTermSettings(userId, next);
        await data.reload();
        setTyped({});
        toast(message);
      } catch (caught) {
        toast(messageOf(caught, 'Could not save your term dates.'), 'error');
      }
    });
  }

  function saveDates() {
    if (!isDateKey(firstDay) || !isDateKey(lastDay)) return toast('Pick both dates.', 'error');
    if (lastDay <= firstDay) return toast('The last day has to be after the first.', 'error');
    save({ ...settings, firstDay, lastDay }, 'Term dates saved.');
  }

  function toggleBreak(on: boolean) {
    if (!on) return save({ ...settings, backOn: null }, 'Classes count as busy again.');
    const guess = term && term.firstDay > today ? term.firstDay : addDays(today, 7);
    save({ ...settings, backOn: guess }, `On break until ${formatDateKey(guess)}.`);
  }

  return (
    <Section title="Your term" tour="term">
      <Card className="flex flex-col gap-4">
        <CheckboxField
          className="-my-1"
          label="I’m on break"
          description="Your classes stop counting as busy."
          checked={onBreak}
          disabled={busy}
          onChange={(e) => toggleBreak(e.target.checked)}
        />
        {onBreak && (
          <TextField
            label="Classes start again"
            type="date"
            min={addDays(today, 1)}
            value={backOn}
            onChange={(e) => {
              const value = e.target.value;
              setTyped((now) => ({ ...now, backOn: value }));
              if (isDateKey(value) && value > today) save({ ...settings, backOn: value }, `On break until ${formatDateKey(value)}.`);
            }}
          />
        )}

        <div className="border-t border-line pt-4">
          <p className="text-base font-medium">
            {term && !custom ? `${term.name}, ${schoolId ? schoolById(schoolId).name : ''}` : 'Your own dates'}
          </p>
          {!term && !custom && (
            <p className="text-sm text-muted">
              {schoolId ? (
                'Your college’s next dates aren’t in yet. Add your own.'
              ) : (
                <>
                  <Link to="/settings" className="underline underline-offset-4">
                    Pick your college
                  </Link>{' '}
                  to fill these in, or add your own.
                </>
              )}
            </p>
          )}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <TextField label="First day" type="date" value={firstDay} onChange={(e) => setTyped((now) => ({ ...now, firstDay: e.target.value }))} />
            <TextField label="Last day" type="date" value={lastDay} onChange={(e) => setTyped((now) => ({ ...now, lastDay: e.target.value }))} />
          </div>
          {changed && (
            <Button className="mt-3 w-full" disabled={busy} onClick={saveDates}>
              Save dates
            </Button>
          )}
          {custom && (
            <Button
              variant="ghost"
              size="sm"
              className="mt-1"
              disabled={busy}
              onClick={() => save({ ...settings, firstDay: null, lastDay: null }, 'Using your college’s dates.')}
            >
              {term ? `Use ${term.name} dates` : 'Clear my dates'}
            </Button>
          )}
        </div>
      </Card>

      {runs.length > 0 && (
        <ul className="mt-2 flex flex-col gap-2" aria-label="Days off coming up">
          {runs.map((day) => (
            <li
              key={day.from}
              className={`flex min-h-[52px] items-center justify-between gap-3 rounded-xl px-5 py-2 text-base ${
                day.off ? 'bg-free-dim text-free' : 'bg-surface'
              }`}
            >
              <span className="min-w-0 truncate font-medium">{day.reason}</span>
              <span className="shrink-0 text-sm">{formatRun(day)}</span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

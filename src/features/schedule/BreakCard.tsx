// src/features/schedule/BreakCard.tsx
import type { Break } from '@/domain/schoolWeek';
import { WEEKDAYS, WEEKDAY_INITIALS } from '@/domain/constants';
import {
  addDays,
  TIME_ZONE,
  daysBetween,
  eachDateKey,
  formatDateKey,
  isoWeekday,
  parseDateKey,
  startOfWeek,
  todayIn,
  type DateKey,
} from '@/domain/zonedTime';
import { cn } from '@/lib/cn';
import { useNow } from '@/lib/useNow';
import Button from '@/components/Button';
import Face from '@/components/Face';

/** Eight school weeks. More rows than that push the button off a phone. */
const MOST_DAYS_DRAWN = 40;

interface Props {
  onBreak: Break;
  /** Left out between terms: last term's classes are gone for good. */
  onShowClasses?: () => void;
  /** One more line: what happens to the classes until then. */
  note?: string;
  /** Whose break it is, on a friend's page. Left out for the student's own. */
  name?: string;
}

/**
 * What a schedule shows while there are no classes: why, the day they start
 * again, and every school day left until then.
 */
export default function BreakCard({ onBreak, onShowClasses, note, name }: Props) {
  const today = todayIn(TIME_ZONE, useNow());
  const { reason, backOn } = onBreak;
  const daysLeft = backOn ? daysBetween(today, backOn) : 0;
  const days = backOn && daysLeft > 0 ? schoolDaysUntil(backOn, today) : [];
  const drawDays = days.length > 0 && days.length <= MOST_DAYS_DRAWN;

  return (
    <section className="flex flex-col gap-6 rounded-3xl bg-surface p-6 lg:flex-row lg:items-center lg:justify-between lg:gap-12 lg:p-8">
      <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:items-start lg:gap-6">
        {!drawDays && <Face mood="asleep" />}
        <div>
          <h2 className="break-words text-title font-medium">{reason}</h2>
          <p className="mt-2 break-words text-lg">
            {backOn
              ? `${name ? `${name}’s classes` : 'Classes'} start again ${formatDateKey(backOn).replace(/ (?=\d+$)/, '\u00a0')}.`
              : 'Next term’s dates aren’t in yet.'}
          </p>
          {daysLeft > 0 && (
            <p className="text-lg text-muted">{daysLeft === 1 ? '1 day' : `${daysLeft} days`} to go.</p>
          )}
          {note && <p className="mt-4 break-words text-base text-muted">{note}</p>}
        </div>
        {/* Under the days on a phone, beside them on a desktop. */}
        {onShowClasses && (
          <Button variant="secondary" className="order-last lg:order-none" onClick={onShowClasses}>
            {name ? 'See their classes' : 'See my classes'}
          </Button>
        )}
      </div>
      {drawDays && <DaysLeft days={days} today={today} />}
    </section>
  );
}

/** Whole weeks, Monday to Friday, ending on the day classes start again. */
function schoolDaysUntil(backOn: DateKey, today: DateKey): DateKey[] {
  // Two days on is still this week from Monday to Friday, and the coming one
  // on a weekend, when this week has no school days left in it.
  const monday = startOfWeek(addDays(today, 2));
  return eachDateKey(monday, backOn).filter((date) => isoWeekday(date) <= 5);
}

/** Hidden from screen readers: the sentence beside it says the same. */
function DaysLeft({ days, today }: { days: readonly DateKey[]; today: DateKey }) {
  const backOn = days[days.length - 1];
  return (
    <div aria-hidden className="grid w-full max-w-md grid-cols-5 gap-1.5 lg:w-80 lg:shrink-0">
      {WEEKDAYS.map((weekday) => (
        <span key={weekday} className="text-center text-sm text-muted">
          {WEEKDAY_INITIALS[weekday]}
        </span>
      ))}
      {days.map((date) => (
        <span
          key={date}
          className={cn(
            'flex h-9 items-center justify-center rounded-full text-base font-medium tabular-nums',
            date === backOn ? 'text-ink ring-2 ring-inset ring-ink' : date < today ? 'bg-raised text-faint' : 'bg-free text-night'
          )}
        >
          {parseDateKey(date).day}
        </span>
      ))}
    </div>
  );
}

/**
 * Above the usual timetable during a break, so it is not taken for this week's.
 * Without `onBack` it is next term's, a few days early.
 */
export function UsualWeekNote({ onBreak, onBack }: { onBreak: Break; onBack?: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface py-3 pl-5 pr-3">
      <div className="min-w-0">
        <p className="text-base font-medium">{onBack ? 'Usual week' : 'New classes'}</p>
        <p className="break-words text-sm text-muted">
          {onBreak.backOn ? `No classes until ${formatDateKey(onBreak.backOn)}.` : `${onBreak.reason}.`}
        </p>
      </div>
      {onBack && (
        <Button variant="secondary" size="sm" className="shrink-0" onClick={onBack}>
          Back to break
        </Button>
      )}
    </div>
  );
}

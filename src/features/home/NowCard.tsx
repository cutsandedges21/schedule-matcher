// src/features/home/NowCard.tsx
import { Link } from 'react-router-dom';
import { CLASS_COLORS } from '@/domain/color';
import type { DayStatus } from '@/domain/today';
import { formatMinutesCompact } from '@/domain/time';
import { buttonClassName } from '@/components/Button';
import Face, { type Mood } from '@/components/Face';

interface Words {
  /** Two short lines, broken by hand so the time never wraps away from "till". */
  headline: [string, string];
  detail: string;
}

function wordsFor(status: DayStatus, dayOff: string | null): Words {
  if (status.kind === 'busy') {
    const { item, until } = status;
    return {
      headline: [item.kind === 'class' ? 'In class' : 'Busy', `till ${formatMinutesCompact(until)}`],
      detail: [item.title, item.where].filter(Boolean).join(', '),
    };
  }
  if (status.next) {
    const { next } = status;
    return {
      headline: ['Free', `till ${formatMinutesCompact(next.startMinute)}`],
      detail: `Then ${next.title}${next.where ? `, ${next.where}` : ''}`,
    };
  }
  if (status.started) return { headline: ['Done', 'for today'], detail: 'Nothing else on.' };
  return { headline: ['Free', 'all day'], detail: dayOff ? `${dayOff}. No classes.` : 'No classes today.' };
}

/**
 * The first thing on Home, readable from arm's length: lime when you are free,
 * the class's own colour when you are in it.
 */
export default function NowCard({
  status,
  dayOff,
  date,
  hour,
}: {
  status: DayStatus;
  /** Why there are no classes, on a day the college is off. */
  dayOff: string | null;
  date: string;
  hour: number;
}) {
  const words = wordsFor(status, dayOff);
  const palette =
    status.kind === 'free'
      ? { block: 'bg-free', text: 'text-night' }
      : status.item.color
        ? (CLASS_COLORS[status.item.color] ?? CLASS_COLORS.indigo)
        : { block: 'bg-ink', text: 'text-night' };
  const night = hour >= 23 || hour < 6;
  const mood: Mood = status.kind === 'busy' ? 'busy' : night ? 'asleep' : 'awake';

  return (
    <section data-tour="now" className={`flex flex-col gap-8 rounded-3xl p-6 ${palette.block} ${palette.text}`}>
      <div className="flex items-start justify-between gap-4">
        <Face mood={mood} />
        <p className="text-base font-medium">{date}</p>
      </div>
      <div>
        <h1 className="text-display font-medium">
          {words.headline[0]}
          <br />
          {words.headline[1]}
        </h1>
        <p className="mt-3 truncate text-lg">{words.detail}</p>
      </div>
    </section>
  );
}

/** What the card is before there is a schedule to read. */
export function AddScheduleCard({ omnivox = false, again = false }: { omnivox?: boolean; /** A new term, and only last term's are in. */ again?: boolean }) {
  return (
    <section className="flex flex-col gap-8 rounded-3xl bg-surface p-6">
      <Face mood="asleep" />
      <div>
        <h1 className="text-title font-medium">{again ? 'Add your new classes' : 'Add your classes'}</h1>
        <p className="mt-2 text-base text-muted">
          {omnivox ? 'Log in to Omnivox and they come in by themselves.' : 'Screenshot your schedule, and your friends can see when you’re free.'}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        {omnivox && (
          <Link to="/coursework/connect" className={buttonClassName('primary', 'w-full')}>
            Get them from Omnivox
          </Link>
        )}
        <Link to="/upload" className={buttonClassName(omnivox ? 'ghost' : 'primary', 'w-full')}>
          Upload a screenshot{omnivox && ' instead'}
        </Link>
      </div>
    </section>
  );
}

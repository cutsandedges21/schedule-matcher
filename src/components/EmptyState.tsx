import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import Face, { type Mood } from './Face';

interface Props {
  title: string;
  body: string;
  /** One button, full width. */
  action?: ReactNode;
  mood?: Mood;
  /** 1 when this is the whole page, 2 under a page that has its own title. */
  level?: 1 | 2;
  /** Carries its own page margin, so a caller that is already padded passes `mx-0 mt-0`. */
  className?: string;
}

/** What a screen shows when it has nothing to show: one card, one thing to do about it. */
export default function EmptyState({ title, body, action, mood = 'asleep', level = 1, className }: Props) {
  const Heading = `h${level}` as const;
  return (
    <div className={cn('mx-4 mt-2 flex flex-col gap-8 rounded-3xl bg-surface p-6 lg:max-w-xl', className)}>
      <Face mood={mood} />
      <div>
        <Heading className="break-words text-title font-medium">{title}</Heading>
        <p className="mt-2 text-base text-muted">{body}</p>
      </div>
      {action && <div className="grid">{action}</div>}
    </div>
  );
}

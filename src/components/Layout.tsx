// src/components/Layout.tsx
//
// Page furniture, so every screen has the same big title, section headings,
// cards and notices without re-deriving the classes each time.
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/cn';
import Icon from './Icon';

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="flex min-h-touch items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="break-words text-title font-medium">{title}</h1>
        {subtitle && <p className="mt-2 text-base text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Section({
  title,
  action,
  children,
  className,
  tour,
}: {
  title: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  /** What the tutorial (features/tour/steps.ts) finds it by. */
  tour?: string;
}) {
  return (
    <section className={className} data-tour={tour}>
      <div className="flex min-h-touch items-center justify-between gap-3">
        <h2 className="text-heading font-medium">{title}</h2>
        {action}
      </div>
      <div className="mt-1">{children}</div>
    </section>
  );
}

/** The "see all of these" link on the right of a Section heading. */
export function MoreLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="flex min-h-touch shrink-0 items-center gap-1 text-sm font-medium text-muted">
      {children}
      <Icon name="chevron-right" className="h-4 w-4" />
    </Link>
  );
}

export function Card({ children, className, tour }: { children: ReactNode; className?: string; tour?: string }) {
  return <div data-tour={tour} className={cn('rounded-2xl bg-surface p-5', className)}>{children}</div>;
}

/** One tappable line in a list. Use with `rowClassName` on a Link or a button. */
export const rowClassName =
  'flex min-h-[64px] w-full items-center gap-3 rounded-xl bg-surface px-4 py-3 text-left active:bg-raised';

const NOTICE_TONES = {
  warning: 'bg-butter-dim text-butter',
  error: 'bg-coral-dim text-coral',
  success: 'bg-surface text-ink',
  info: 'bg-surface text-muted',
} as const;

export function Notice({
  tone = 'info',
  children,
  className,
}: {
  tone?: keyof typeof NOTICE_TONES;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      role={tone === 'error' ? 'alert' : undefined}
      className={cn('rounded-xl px-4 py-3 text-sm leading-relaxed', NOTICE_TONES[tone], className)}
    >
      {children}
    </div>
  );
}

/** A quiet "nothing here yet" inside a card or section — EmptyState is the full-page version. */
export function InlineEmpty({ children }: { children: ReactNode }) {
  return <p className="rounded-xl bg-surface px-4 py-4 text-base text-muted">{children}</p>;
}

/** Full literal classes, never interpolated: see src/domain/color.ts. */
const BADGE_TONES = {
  grey: 'bg-raised text-ink',
  yellow: 'bg-butter text-night',
  red: 'bg-coral text-night',
  green: 'bg-mint text-night',
  blue: 'bg-azure text-night',
  purple: 'bg-lilac text-night',
} as const;

export type BadgeTone = keyof typeof BADGE_TONES;

export function Badge({ children, tone = 'grey' }: { children: ReactNode; tone?: BadgeTone }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold leading-none ${BADGE_TONES[tone]}`}
    >
      {children}
    </span>
  );
}

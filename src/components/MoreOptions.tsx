// src/components/MoreOptions.tsx
import type { ReactNode } from 'react';
import Icon from './Icon';

/**
 * The fields most people never touch, folded away. `summary` is what they are
 * set to when that is worth knowing with the drawer shut.
 */
export default function MoreOptions({
  label = 'More options',
  summary,
  open,
  children,
}: {
  label?: string;
  summary?: string;
  /** Starts open, e.g. because something inside is already filled in. */
  open?: boolean;
  children: ReactNode;
}) {
  return (
    <details className="group rounded-2xl bg-surface px-5" open={open}>
      <summary className="flex min-h-[60px] items-center justify-between gap-3">
        <span className="min-w-0">
          <span className="block text-base">{label}</span>
          {summary && <span className="block truncate text-sm text-muted">{summary}</span>}
        </span>
        <Icon name="chevron-down" className="h-5 w-5 shrink-0 text-muted transition-transform group-open:rotate-180" />
      </summary>
      <div className="flex flex-col gap-4 pb-5 pt-1">{children}</div>
    </details>
  );
}

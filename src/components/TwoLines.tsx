// src/components/TwoLines.tsx
import type { ReactNode } from 'react';

/** The middle of a list row: a name, and one quieter line under it. `whole` lets them wrap instead of cutting them off. */
export default function TwoLines({ title, detail, whole = false }: { title: ReactNode; detail: ReactNode; whole?: boolean }) {
  const fit = whole ? 'text-balance break-words' : 'truncate';
  return (
    <span className="min-w-0 flex-1">
      <span className={`block text-base font-medium ${fit}`}>{title}</span>
      <span className={`block text-sm text-muted ${fit}`}>{detail}</span>
    </span>
  );
}

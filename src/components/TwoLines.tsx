// src/components/TwoLines.tsx
import type { ReactNode } from 'react';

/** The middle of a list row: a name, and one quieter line under it. */
export default function TwoLines({ title, detail }: { title: ReactNode; detail: ReactNode }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block truncate text-base font-medium">{title}</span>
      <span className="block truncate text-sm text-muted">{detail}</span>
    </span>
  );
}

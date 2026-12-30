// src/components/Tile.tsx
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import Icon, { type IconName } from './Icon';

/** A square way into another screen, with one line on what is waiting there. */
export default function Tile({
  to,
  icon,
  label,
  detail,
  badge,
}: {
  to: string;
  icon: IconName;
  label: string;
  /** Keeps its line while it loads, so the grid never jumps. */
  detail?: ReactNode;
  badge?: ReactNode;
}) {
  return (
    <Link to={to} className="flex min-h-[116px] min-w-0 flex-col justify-between rounded-2xl bg-surface p-5 active:bg-raised">
      <span className="flex items-start justify-between gap-2">
        <Icon name={icon} className="h-6 w-6" />
        {badge}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-lg font-medium leading-tight">{label}</span>
        <span className="block truncate text-sm text-muted">{detail ?? '\u00a0'}</span>
      </span>
    </Link>
  );
}

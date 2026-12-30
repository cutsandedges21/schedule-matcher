// src/components/ZoneNote.tsx
import type { ReactNode } from 'react';
import { browserTimeZone, timeZoneCity } from '@/domain/zonedTime';
import { cn } from '@/lib/cn';

/**
 * Whose clock the times beside it are on. A space keeps the zone it was made
 * in, so this only speaks up when that is not the clock on the reader's wall.
 */
export default function ZoneNote({ zone, className, children }: { zone: string; className?: string; children?: ReactNode }) {
  if (zone === browserTimeZone()) return null;
  return (
    <p className={cn('text-sm text-muted', className)}>
      Times are in {timeZoneCity(zone)} time. {children}
    </p>
  );
}

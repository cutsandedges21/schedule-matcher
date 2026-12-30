// src/components/Avatar.tsx
import { CLASS_COLORS, colorForClass } from '@/domain/color';

const SIZES = {
  sm: 'h-7 w-7 text-[11px]',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-lg',
} as const;

/**
 * Initials on a colour picked by hashing the username — the same hash that
 * colours classes, so a student's dot is the same colour on every screen and
 * for every viewer. Full literal classes from CLASS_COLORS, never interpolated.
 */
export default function Avatar({ username, size = 'md' }: { username: string; size?: keyof typeof SIZES }) {
  const palette = CLASS_COLORS[colorForClass(username)] ?? CLASS_COLORS.indigo;
  const initials = username.replace(/[^a-z0-9]/gi, '').slice(0, 2).toUpperCase() || '?';

  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold leading-none ${SIZES[size]} ${palette.block} ${palette.text}`}
    >
      {initials}
    </span>
  );
}

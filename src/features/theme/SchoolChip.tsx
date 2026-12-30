// src/features/theme/SchoolChip.tsx
import { DEFAULT_SCHOOL_ID, schoolById } from '@/domain/schools';

/**
 * A student's college, in its own colours: inline styles, because they come
 * from data and Tailwind class names must never be interpolated. The app itself
 * looks the same at every school.
 *
 * "College" is dropped so it fits next to a name on a phone.
 *
 * Renders nothing for a student who has not picked one, and nothing for an id
 * we no longer ship — an empty space says less wrong than a wrong college.
 */
export default function SchoolChip({ school }: { school: string | null }) {
  if (!school || school === DEFAULT_SCHOOL_ID) return null;

  const found = schoolById(school);
  if (found.id === DEFAULT_SCHOOL_ID) return null;

  return (
    <span
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-1 text-xs font-semibold leading-none"
      style={{ backgroundColor: found.accentSoft, color: found.accentStrong }}
    >
      <span
        aria-hidden
        className="h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: found.accent }}
      />
      {found.name.replace(' College', '')}
    </span>
  );
}

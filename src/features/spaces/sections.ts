// src/features/spaces/sections.ts
import type { IconName } from '@/components/Icon';

export interface SpaceSection {
  /** Path under `/spaces/:id`. */
  to: string;
  label: string;
  icon: IconName;
}

export const SPACE_SECTIONS: readonly SpaceSection[] = [
  { to: 'availability', label: 'Find a time', icon: 'compare' },
  { to: 'calendar', label: 'Calendar', icon: 'calendar' },
  { to: 'tasks', label: 'Tasks', icon: 'tasks' },
  { to: 'polls', label: 'Polls', icon: 'poll' },
  { to: 'resources', label: 'Links and files', icon: 'link' },
  { to: 'members', label: 'Members', icon: 'users' },
  { to: 'settings', label: 'Settings', icon: 'settings' },
];

export interface SpacePlace {
  /** The page's title, or null where the page writes its own (a poll's question, an event's name). */
  title: string | null;
  /** Where the back button goes, under `/spaces/:id`. Empty is the space itself. */
  back: string;
  /** What the back button says; null means the space's name. */
  backLabel: string | null;
}

/**
 * Where a path inside a space sits. Null for the space's own front page.
 *
 * `rest` is everything after `/spaces/:id/`. An event lives in the calendar and
 * a poll lives in Polls, so that is where back goes from each.
 */
export function spacePlace(rest: string): SpacePlace | null {
  const parts = rest.split('/').filter(Boolean);
  if (parts.length === 0) return null;
  if (parts.length === 1) {
    const section = SPACE_SECTIONS.find((s) => s.to === parts[0]);
    return { title: section?.label ?? null, back: '', backLabel: null };
  }
  if (parts[0] === 'events' && parts[2] === 'edit') {
    return { title: null, back: `events/${parts[1]}`, backLabel: 'Event' };
  }
  if (parts[0] === 'events') return { title: null, back: 'calendar', backLabel: 'Calendar' };
  return { title: null, back: parts[0], backLabel: SPACE_SECTIONS.find((s) => s.to === parts[0])?.label ?? null };
}

import { colorForClass } from './color';
import type { ClassMeeting, ExtractedClass, Profile } from './types';
import { TIME_ZONE, todayIn } from './zonedTime';

export interface ClassRow {
  id: string;
  user_id: string;
  name: string;
  instructor: string | null;
  room: string | null;
  course_code: string | null;
  section: string | null;
  days: number[];
  start_minute: number;
  end_minute: number;
  color: string;
  sort_order: number;
  created_at?: string;
}

/** The column list for every `classes` select. Keep it next to ClassRow. */
export const CLASS_COLUMNS =
  'id, user_id, name, instructor, room, course_code, section, days, start_minute, end_minute, color, sort_order, created_at';

export interface ProfileRow {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  invite_code: string;
  school: string | null;
  banner: string | null;
  shiny_username: boolean;
  pinned: boolean;
}

/**
 * The column list for every `profiles` select, in one place. It used to be
 * written out at seven call sites — including twice inside the embedded
 * `requester:profiles!…()` / `addressee:profiles!…()` joins in useFriends,
 * which a grep for `from('profiles')` does not surface. Missing one when a
 * column is added fails silently: that screen just sees `undefined` for the
 * new field, with no error anywhere. Keep this next to ProfileRow — they are
 * the same fact stated twice, and they have to change together.
 *
 * `cosmetic` and `effect` are left out on purpose. The table still has them,
 * from when a card could also have a colour and an effect; nothing reads or
 * writes them now.
 */
export const PROFILE_COLUMNS =
  'id, username, display_name, avatar_url, invite_code, school, banner, shiny_username, pinned';

export function rowToMeeting(row: ClassRow): ClassMeeting {
  return {
    id: row.id,
    name: row.name,
    instructor: row.instructor,
    room: row.room,
    courseCode: row.course_code,
    section: row.section,
    days: row.days,
    startMinute: row.start_minute,
    endMinute: row.end_minute,
    color: row.color,
    ...(row.created_at ? { savedOn: todayIn(TIME_ZONE, Date.parse(row.created_at)) } : {}),
  };
}

export function rowToProfile(row: ProfileRow): Profile {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    inviteCode: row.invite_code,
    school: row.school,
    banner: row.banner,
    shinyUsername: row.shiny_username,
    pinned: row.pinned,
  };
}

/**
 * A saved class → an editable form value.
 *
 * `id` and `color` are dropped rather than carried: `saveSchedule` assigns
 * colour from the class name and lets Postgres assign ids, so keeping either
 * one here would create a second source of truth that silently goes stale the
 * moment a student renames a class.
 *
 * `days` is copied. Nothing in the edit path mutates arrays in place today,
 * but aliasing the loaded schedule's array into the draft would make the
 * dirty check (domain/scheduleEdit.ts) compare an array against itself and
 * always report "no changes" if that ever stopped being true.
 */
export function meetingToExtracted(meeting: ClassMeeting): ExtractedClass {
  return {
    name: meeting.name,
    instructor: meeting.instructor,
    room: meeting.room,
    courseCode: meeting.courseCode,
    section: meeting.section,
    days: [...meeting.days],
    startMinute: meeting.startMinute,
    endMinute: meeting.endMinute,
  };
}

/**
 * In-progress edit state → meetings the grid can render, for the live preview.
 *
 * Colour comes from `colorForClass`, the same deterministic name hash
 * `saveSchedule` uses, so the colour a student sees while editing is the
 * colour the block will actually have once saved — including when renaming a
 * class moves it to a different palette entry.
 *
 * `id` is positional and exists only to key the React list. It never reaches
 * the database: saving goes through `saveSchedule`, which builds its own rows
 * and lets Postgres assign real ids.
 */
export function extractedToPreviewMeetings(classes: ExtractedClass[]): ClassMeeting[] {
  return classes.map((c, index) => ({
    id: `preview-${index}`,
    name: c.name,
    instructor: c.instructor,
    room: c.room,
    courseCode: c.courseCode,
    section: c.section,
    days: c.days,
    startMinute: c.startMinute,
    endMinute: c.endMinute,
    color: colorForClass(c.name),
  }));
}

/**
 * The inverse of the id `extractedToPreviewMeetings` assigns.
 *
 * Lives here rather than at the call site so the preview-id format is written
 * down exactly once. Returns null for anything else — a saved class carries a
 * real uuid, and the mobile editor uses that to tell "tapped a live draft
 * block" from "tapped a block rendered off the database".
 */
export function previewIndexOf(meeting: ClassMeeting): number | null {
  const match = /^preview-(\d+)$/.exec(meeting.id);
  return match ? Number(match[1]) : null;
}

/** One meeting block: a class at one time, repeating on one or more weekdays. */
export interface ClassMeeting {
  id: string;
  name: string;
  instructor: string | null;
  room: string | null;
  courseCode: string | null;
  section: string | null;
  days: number[];
  startMinute: number;
  endMinute: number;
  color: string;
  /** The day it was last saved, which says what term it is for. Absent in a preview. */
  savedOn?: string;
}

/** What the Edge Function returns — no id, no colour, not yet persisted. */
export interface ExtractedClass {
  name: string;
  instructor: string | null;
  room: string | null;
  courseCode: string | null;
  section: string | null;
  days: number[];
  startMinute: number;
  endMinute: number;
}

export interface Interval {
  start: number;
  end: number;
}

export interface AxisRange {
  startMinute: number;
  endMinute: number;
}

export interface Profile {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  inviteCode: string;
  /** School id from `domain/schools`, or null for the default theme. */
  school: string | null;
  /** Banner id from `domain/banners`, or null for the plain friend card. */
  banner: string | null;
  /**
   * Looped shiny-gold username animation, awarded for purchasing a cosmetic.
   * Not client-settable — see migration 0011 — so unlike `banner` there is no
   * matching "null means default" picker state here.
   */
  shinyUsername: boolean;
  /**
   * The one official account (schedulematcher.info@gmail.com, migration
   * 0015) that should always render last in a friends list, regardless of
   * when the friendship was created. Not client-settable, same reasoning as
   * shinyUsername.
   */
  pinned: boolean;
}

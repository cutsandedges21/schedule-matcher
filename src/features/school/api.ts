// src/features/school/api.ts
//
// College calendars and a student's own term dates (migration 0020).
import { supabase } from '@/lib/supabase';
import { throwIfError } from '@/lib/supabaseErrors';
import { buildCalendar, type ClassCalendar } from '@/domain/classDays';
import type { CollegeTerm } from '@/domain/classTerms';
import type { ClassDay, CollegeDate, SchoolTerm, TermSettings } from '@/domain/schoolCalendar';
import type { DateKey } from '@/domain/zonedTime';

export async function saveSchool(userId: string, school: string | null): Promise<void> {
  const { error } = await supabase.from('profiles').update({ school }).eq('id', userId);
  throwIfError(error, 'Could not save your school. Check your connection and try again.');
}

export async function listSchoolTerms(school: string): Promise<SchoolTerm[]> {
  const { data, error } = await supabase
    .from('school_terms')
    .select('name, first_day, last_day')
    .eq('school', school)
    .order('first_day');
  throwIfError(error, 'Could not load your college’s dates.');
  return ((data ?? []) as { name: string; first_day: string; last_day: string }[]).map((t) => ({
    name: t.name,
    firstDay: t.first_day,
    lastDay: t.last_day,
  }));
}

/** Every college's terms, with what decides which classes show (migrations 0020 and 0036). */
export async function listCollegeTerms(): Promise<CollegeTerm[]> {
  const { data, error } = await supabase
    .from('school_terms')
    .select('school, name, first_day, last_day, break_until, show_from');
  throwIfError(error, 'Could not load college dates.');
  type Row = { school: string; name: string; first_day: string; last_day: string; break_until: string | null; show_from: string | null };
  return ((data ?? []) as Row[]).map((t) => ({
    school: t.school,
    name: t.name,
    firstDay: t.first_day,
    lastDay: t.last_day,
    breakUntil: t.break_until,
    showFrom: t.show_from,
  }));
}

/** Deadlines, exams and the rest (migration 0035) that touch the dates from `from` to `to`. */
export async function listCollegeDates(school: string | null, from: DateKey, to: DateKey): Promise<CollegeDate[]> {
  if (school === null) return [];
  const { data, error } = await supabase
    .from('school_dates')
    .select('title, note, first_day, last_day, exams')
    .eq('school', school)
    .lte('first_day', to)
    .gte('last_day', from)
    .order('first_day')
    .order('title');
  throwIfError(error, 'Could not load your college’s dates.');
  type Row = { title: string; note: string | null; first_day: string; last_day: string; exams: boolean };
  return ((data ?? []) as Row[]).map((d) => ({
    title: d.title,
    note: d.note,
    firstDay: d.first_day,
    lastDay: d.last_day,
    exams: d.exams,
  }));
}

export async function getTermSettings(userId: string): Promise<TermSettings> {
  const { data, error } = await supabase
    .from('class_term_settings')
    .select('first_day, last_day, back_on')
    .eq('user_id', userId)
    .maybeSingle();
  throwIfError(error, 'Could not load your term dates.');
  const row = data as { first_day: string | null; last_day: string | null; back_on: string | null } | null;
  return { firstDay: row?.first_day ?? null, lastDay: row?.last_day ?? null, backOn: row?.back_on ?? null };
}

export async function saveTermSettings(userId: string, settings: TermSettings): Promise<void> {
  const { error } = await supabase.from('class_term_settings').upsert(
    { user_id: userId, first_day: settings.firstDay, last_day: settings.lastDay, back_on: settings.backOn },
    { onConflict: 'user_id' }
  );
  throwIfError(error, 'Could not save your term dates.');
}

/** My dates that differ from an ordinary week, with the reason for each. */
export async function listMyClassDays(from: DateKey, to: DateKey): Promise<ClassDay[]> {
  const { data, error } = await supabase.rpc('my_class_days', { p_from: from, p_to: to });
  throwIfError(error, 'Could not load your days off.');
  return ((data ?? []) as { day: string; weekday: number | null; reason: string }[])
    .map((d) => ({ date: d.day, weekday: d.weekday, reason: d.reason }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Who has classes on which dates: mine as the database works them out, and
 * every college's published dates for friends. All of it or none: half a
 * calendar would call one person off and another in class on the same holiday.
 */
export async function loadClassCalendar(viewerSchool: string | null, from: DateKey, to: DateKey): Promise<ClassCalendar> {
  const [terms, days, mine] = await Promise.all([
    listCollegeTerms(),
    supabase.from('school_days').select('school, day, follows_weekday, reason').gte('day', from).lte('day', to),
    listMyClassDays(from, to),
  ]);
  throwIfError(days.error, 'Could not load college dates.');

  type DayRow = { school: string; day: string; follows_weekday: number | null; reason: string };
  return buildCalendar({
    from,
    to,
    viewerSchool,
    mine,
    terms,
    listed: ((days.data ?? []) as DayRow[]).map((d) => ({
      school: d.school,
      date: d.day,
      weekday: d.follows_weekday,
      reason: d.reason,
    })),
  });
}

// src/features/school/api.ts
//
// College calendars and a student's own term dates (migration 0020).
import { supabase } from '@/lib/supabase';
import { throwIfError } from '@/lib/supabaseErrors';
import { schoolDayFor, type ClassDay, type SchoolTerm, type TermSettings } from '@/domain/schoolCalendar';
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

/** The day's exception at each of these colleges. A college with an ordinary day is left out. */
export async function listSchoolExceptions(schools: string[], date: DateKey): Promise<Map<string, ClassDay>> {
  const out = new Map<string, ClassDay>();
  if (schools.length === 0) return out;

  const [terms, days] = await Promise.all([
    supabase.from('school_terms').select('school, first_day, last_day, break_until').in('school', schools),
    supabase.from('school_days').select('school, follows_weekday, reason').in('school', schools).eq('day', date),
  ]);
  throwIfError(terms.error ?? days.error, 'Could not load college dates.');

  type TermRow = { school: string; first_day: string; last_day: string; break_until: string | null };
  type DayRow = { school: string; follows_weekday: number | null; reason: string };
  for (const school of schools) {
    const row = ((days.data ?? []) as DayRow[]).find((d) => d.school === school);
    const found = schoolDayFor(
      date,
      ((terms.data ?? []) as TermRow[])
        .filter((t) => t.school === school)
        .map((t) => ({ firstDay: t.first_day, lastDay: t.last_day, breakUntil: t.break_until })),
      row ? { date, weekday: row.follows_weekday, reason: row.reason } : null
    );
    if (found) out.set(school, found);
  }
  return out;
}

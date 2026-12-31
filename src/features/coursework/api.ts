// src/features/coursework/api.ts
import { supabase } from '@/lib/supabase';
import { throwIfError } from '@/lib/supabaseErrors';
import { useAsyncData } from '@/lib/useAsyncData';
import { COURSEWORK_COLUMNS, rowToCoursework, type Category, type CourseworkItem, type CourseworkRow, type CourseworkSync } from '@/domain/coursework';
import { readFound, type FoundSchedule } from '@/domain/omnivoxSchedule';

export interface Coursework {
  sync: CourseworkSync;
  items: CourseworkItem[];
  /** The class schedule Omnivox has, until the student has looked at it. */
  schedule: FoundSchedule | null;
}

const FAILED = 'Could not load your tests and due dates.';

/**
 * Null for a student who does not have this, which is nearly everyone: they
 * are never shown a sign of it. Row-level security returns only your own rows,
 * so neither query names a student.
 * Someone who removed their data is as new: nothing there, and asked to connect.
 */
export async function loadCoursework(): Promise<Coursework | null> {
  const sync = await supabase.from('coursework_sync').select('enabled, status, last_ok_at, hidden, schedule, schedule_new').maybeSingle();
  throwIfError(sync.error, FAILED);
  const row = sync.data as (Pick<CourseworkSync, 'status' | 'hidden'> & { enabled: boolean; last_ok_at: string | null; schedule: unknown; schedule_new: boolean }) | null;
  if (!row) return null;
  if (!row.enabled) return { sync: { status: 'ok', lastOkAt: null, hidden: row.hidden }, items: [], schedule: null };

  const items = await supabase.from('coursework').select(COURSEWORK_COLUMNS).order('due_at');
  throwIfError(items.error, FAILED);
  return {
    sync: { status: row.status, lastOkAt: row.last_ok_at === null ? null : Date.parse(row.last_ok_at), hidden: row.hidden },
    items: ((items.data ?? []) as unknown as CourseworkRow[]).map(rowToCoursework),
    schedule: row.schedule_new ? readFound(row.schedule) : null,
  };
}

/** Whether this student has any of it. The tutorial only shows what they will find in their own app. */
export async function hasCoursework(): Promise<boolean> {
  const { data, error } = await supabase.from('coursework_sync').select('enabled').maybeSingle();
  throwIfError(error, FAILED);
  return data !== null;
}

export function useCoursework() {
  return useAsyncData(loadCoursework, [], FAILED, 'coursework:mine');
}

export async function setCourseworkDone(id: string, doneAt: number | null): Promise<void> {
  const { error } = await supabase
    .from('coursework')
    .update({ done_at: doneAt === null ? null : new Date(doneAt).toISOString() })
    .eq('id', id);
  throwIfError(error, 'Could not save that. Try again.');
}

/** Off only hides it: everything a login brought stays, so on shows it again at once. */
export async function showCoursework(what: Category, on: boolean): Promise<void> {
  const { error } = await supabase.rpc('show_coursework', { p_what: what, p_on: on });
  throwIfError(error, 'Could not save that. Try again.');
}

/** The student looked at the class schedule from Omnivox. It is offered again when it changes there. */
export async function scheduleChecked(): Promise<void> {
  const { error } = await supabase.rpc('schedule_checked');
  throwIfError(error, 'Could not save that. Try again.');
}

/**
 * A pass for the login box: where the box is, and proof of who is asking. Good for two minutes.
 * Only after the student agreed: it also switches this on again for someone who had removed it.
 */
export async function startConnecting(): Promise<{ url: string; ticket: string }> {
  const on = await supabase.rpc('connect_coursework');
  throwIfError(on.error, 'Could not open the Omnivox login. Try again.');
  const { data, error } = await supabase.functions.invoke('omnivox-connect', { body: { action: 'connect' } });
  const { url, ticket } = (data ?? {}) as { url?: unknown; ticket?: unknown };
  if (error || typeof url !== 'string' || typeof ticket !== 'string') throw new Error('Could not open the Omnivox login. Try again.');
  return { url, ticket };
}

/** The dates go and syncing stops, whether or not the login server answers. It asks every hour if you still have this, and forgets you by itself if not. */
export async function disconnectCoursework(): Promise<void> {
  await supabase.functions.invoke('omnivox-connect', { body: { action: 'disconnect' } }).catch(() => {});
  const { error } = await supabase.rpc('disconnect_coursework');
  throwIfError(error, 'Could not remove your Omnivox data. Try again.');
}

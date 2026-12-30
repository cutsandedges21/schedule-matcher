// src/features/school/useClassCalendar.ts
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/features/auth/AuthProvider';
import { buildCalendar, type ClassCalendar } from '@/domain/classDays';
import { addDays, type DateKey } from '@/domain/zonedTime';
import { useAsyncData } from '@/lib/useAsyncData';
import { loadClassCalendar } from './api';

/** Two weeks back holds the start of a break; most of a year ahead, the day it ends. The database allows 366 days. */
const DAYS_BACK = 14;
const DAYS_AHEAD = 350;
/** Nobody waits longer than this for a calendar. A late answer still counts. */
const PATIENCE_MS = 2000;

export function classCalendarDates(today: DateKey): { from: DateKey; to: DateKey } {
  return { from: addDays(today, -DAYS_BACK), to: addDays(today, DAYS_AHEAD) };
}

/**
 * Who has classes on which dates, for the student and their friends. Until it
 * has loaded, or if it cannot be, every day is an ordinary one.
 */
export function useClassCalendar(today: DateKey): { calendar: ClassCalendar; loading: boolean } {
  const { profile } = useAuth();
  const viewerSchool = profile?.school ?? null;
  const { from, to } = classCalendarDates(today);

  const { data, loading } = useAsyncData(
    () => loadClassCalendar(viewerSchool, from, to),
    [viewerSchool, from, to],
    '',
    `calendar:everyone:${viewerSchool}:${from}`
  );
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setWaited(true), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, []);

  const ordinary = useMemo(
    () => buildCalendar({ from, to, viewerSchool, mine: [], terms: [], listed: [] }),
    [from, to, viewerSchool]
  );
  return { calendar: data ?? ordinary, loading: loading && data === undefined && !waited };
}

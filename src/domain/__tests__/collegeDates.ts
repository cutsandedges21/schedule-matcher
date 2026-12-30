import type { ClassDay, TermDates } from '../schoolCalendar';
import { eachDateKey } from '../zonedTime';

// Vanier and Dawson, 2026-27, as migration 0020 seeds them.

export const TERMS: (TermDates & { school: string })[] = [
  { school: 'dawson', firstDay: '2026-08-20', lastDay: '2026-12-09', breakUntil: null },
  { school: 'dawson', firstDay: '2027-01-20', lastDay: '2027-05-17', breakUntil: '2027-07-31' },
  { school: 'vanier', firstDay: '2026-08-24', lastDay: '2026-12-10', breakUntil: null },
  { school: 'vanier', firstDay: '2027-01-19', lastDay: '2027-05-14', breakUntil: '2027-07-31' },
];

const off = (school: string, from: string, to: string, reason: string) =>
  eachDateKey(from, to).map((date) => ({ school, date, weekday: null, reason }));

export const LISTED: (ClassDay & { school: string })[] = [
  ...off('dawson', '2027-03-15', '2027-03-19', 'Study break'),
  { school: 'dawson', date: '2027-03-25', weekday: 5, reason: 'Friday schedule' },
  ...off('dawson', '2027-03-26', '2027-03-26', 'Good Friday'),
  ...off('dawson', '2027-03-29', '2027-03-29', 'Easter Monday'),
  ...off('dawson', '2027-04-16', '2027-04-16', 'Study day'),
  ...off('dawson', '2027-05-12', '2027-05-12', 'Language exit exams'),
  ...off('vanier', '2027-03-08', '2027-03-12', 'Study break'),
  { school: 'vanier', date: '2027-03-25', weekday: 1, reason: 'Monday schedule' },
  ...off('vanier', '2027-03-26', '2027-03-26', 'Good Friday'),
  ...off('vanier', '2027-03-29', '2027-03-29', 'Easter Monday'),
  ...off('vanier', '2027-04-13', '2027-04-13', 'Pre-EUF exam day'),
  ...off('vanier', '2027-05-12', '2027-05-12', 'Language exit exams'),
];

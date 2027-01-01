import type { CollegeTerm } from '../classTerms';
import type { ClassDay } from '../schoolCalendar';
import { eachDateKey } from '../zonedTime';

// Vanier and Dawson, 2026-27, as migrations 0020 and 0036 have them.

export const TERMS: CollegeTerm[] = [
  { school: 'dawson', name: 'Fall 2026', firstDay: '2026-08-20', lastDay: '2026-12-09', breakUntil: null, showFrom: null },
  { school: 'dawson', name: 'Winter 2027', firstDay: '2027-01-20', lastDay: '2027-05-17', breakUntil: '2027-07-31', showFrom: '2027-01-18' },
  { school: 'vanier', name: 'Fall 2026', firstDay: '2026-08-24', lastDay: '2026-12-10', breakUntil: null, showFrom: null },
  { school: 'vanier', name: 'Winter 2027', firstDay: '2027-01-19', lastDay: '2027-05-14', breakUntil: '2027-07-31', showFrom: '2027-01-15' },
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

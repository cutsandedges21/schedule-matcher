// src/domain/month.ts
//
// A calendar month as the grids draw it. A month is the DateKey of its first day.
import { addDays, eachDateKey, isoWeekday, parseDateKey, type DateKey } from './zonedTime';

export function monthOf(date: DateKey): DateKey {
  return `${date.slice(0, 7)}-01`;
}

export function addMonths(month: DateKey, count: number): DateKey {
  const { year, month: m } = parseDateKey(month);
  const index = year * 12 + (m - 1) + count;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}-01`;
}

/** Every date in the month. */
export function monthDays(month: DateKey): DateKey[] {
  return eachDateKey(month, addDays(addMonths(month, 1), -1));
}

/** Empty cells before the 1st, in a week that starts on Monday. */
export function leadingBlanks(month: DateKey): number {
  return isoWeekday(month) - 1;
}

const NAME = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long' });

/** "February", or "February 2028" once it is not this year. */
export function monthLabel(month: DateKey, today: DateKey): string {
  const { year, month: m } = parseDateKey(month);
  const name = NAME.format(new Date(Date.UTC(year, m - 1, 1, 12)));
  return year === parseDateKey(today).year ? name : `${name} ${year}`;
}

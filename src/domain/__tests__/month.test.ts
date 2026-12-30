import { describe, expect, it } from 'vitest';
import { addMonths, leadingBlanks, monthDays, monthLabel, monthOf } from '../month';

describe('month', () => {
  it('is named by its first day', () => {
    expect(monthOf('2027-02-14')).toBe('2027-02-01');
  });

  it('steps across years both ways', () => {
    expect(addMonths('2026-12-01', 1)).toBe('2027-01-01');
    expect(addMonths('2027-01-01', -1)).toBe('2026-12-01');
    expect(addMonths('2027-02-01', 11)).toBe('2028-01-01');
  });

  it('has the right number of days, leap years included', () => {
    expect(monthDays('2027-02-01')).toHaveLength(28);
    expect(monthDays('2028-02-01')).toHaveLength(29);
    expect(monthDays('2027-03-01').at(-1)).toBe('2027-03-31');
  });

  it('starts weeks on Monday', () => {
    // 1 February 2027 is a Monday, 1 May 2027 a Saturday, 1 August 2027 a Sunday.
    expect(leadingBlanks('2027-02-01')).toBe(0);
    expect(leadingBlanks('2027-05-01')).toBe(5);
    expect(leadingBlanks('2027-08-01')).toBe(6);
  });

  it('only says the year when it is not this one', () => {
    expect(monthLabel('2027-02-01', '2027-02-14')).toBe('February');
    expect(monthLabel('2028-01-01', '2027-02-14')).toBe('January 2028');
  });
});

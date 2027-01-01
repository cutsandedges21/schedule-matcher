import { describe, expect, it } from 'vitest';
import { runOn, standingOf, termsFor } from '../classTerms';
import type { ClassMeeting } from '../types';
import { TERMS } from './collegeDates';

const saved = (savedOn?: string): ClassMeeting[] => [
  { id: 'c', name: 'Chem', instructor: null, room: null, courseCode: null, section: null, days: [2], startMinute: 600, endMinute: 720, color: 'indigo', savedOn },
];
const vanier = termsFor('vanier', TERMS);
const dawson = termsFor('dawson', TERMS);
const on = (today: string, savedOn: string, terms = vanier) => standingOf(saved(savedOn), terms, today);

describe('standingOf', () => {
  it('shows fall classes through the last day of classes, and never again', () => {
    expect(on('2026-12-10', '2026-09-01')).toEqual({ kind: 'shown', startsOn: null });
    expect(on('2026-12-11', '2026-09-01')).toEqual({ kind: 'old', from: '2027-01-15', due: false });
    expect(on('2026-12-10', '2026-09-01', dawson).kind).toBe('old'); // Dawson ends a day earlier
    expect(on('2027-01-15', '2026-12-10')).toEqual({ kind: 'old', from: null, due: true });
    expect(on('2027-03-02', '2026-12-10').kind).toBe('old');
  });

  it('shows new classes from the last day of registration', () => {
    expect(on('2027-01-14', '2027-01-09')).toEqual({ kind: 'waiting', from: '2027-01-15' });
    expect(on('2027-01-15', '2027-01-09')).toEqual({ kind: 'shown', startsOn: '2027-01-19' });
    expect(on('2027-01-19', '2027-01-09')).toEqual({ kind: 'shown', startsOn: null });
    expect(on('2027-01-17', '2027-01-09', dawson)).toEqual({ kind: 'waiting', from: '2027-01-18' });
    expect(on('2027-01-18', '2027-01-09', dawson)).toEqual({ kind: 'shown', startsOn: '2027-01-20' });
  });

  it('works the same after winter, with next fall not in the table yet', () => {
    expect(on('2027-05-15', '2027-01-09')).toEqual({ kind: 'old', from: null, due: false });
    expect(on('2027-08-25', '2027-01-09')).toEqual({ kind: 'old', from: null, due: true });
    expect(on('2027-08-25', '2027-08-20')).toEqual({ kind: 'shown', startsOn: null });
  });

  it('leaves classes alone when nothing is known', () => {
    expect(standingOf(saved('2026-09-01'), [], '2026-12-31').kind).toBe('shown');
    expect(standingOf(saved(), vanier, '2026-12-31').kind).toBe('shown');
  });
});

describe('termsFor', () => {
  it('gives every other student what both colleges agree on', () => {
    for (const school of [null, 'john-abbott']) {
      const terms = termsFor(school, TERMS);
      expect(terms.map((t) => [t.firstDay, t.lastDay, t.showFrom])).toEqual([
        ['2026-08-20', '2026-12-10', '2026-08-20'],
        ['2027-01-19', '2027-05-17', '2027-01-15'],
      ]);
      expect(on('2026-12-31', '2026-09-01', terms).kind).toBe('old');
    }
  });

  it('waits until every college has the term', () => {
    expect(termsFor(null, TERMS.slice(0, 3)).map((t) => t.name)).toEqual(['Fall 2026']);
  });
});

describe('runOn', () => {
  it('leaves last semester’s classes off every date of the Calendar', () => {
    for (const date of ['2026-11-10', '2026-12-31', '2027-02-02']) {
      expect(runOn(date, saved('2026-09-01'), vanier, '2026-12-31')).toBe(false);
    }
  });

  it('keeps a semester’s classes inside it', () => {
    expect(runOn('2026-11-10', saved('2026-09-01'), vanier, '2026-11-03')).toBe(true);
    expect(runOn('2027-02-02', saved('2026-09-01'), vanier, '2026-11-03')).toBe(false);
    expect(runOn('2027-02-02', saved('2027-01-09'), vanier, '2027-01-16')).toBe(true);
    expect(runOn('2026-11-10', saved('2027-01-09'), vanier, '2027-01-16')).toBe(false);
  });
});

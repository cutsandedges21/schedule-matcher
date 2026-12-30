// @vitest-environment jsdom
// src/features/schedule/__tests__/BreakCard.test.tsx
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Break } from '@/domain/schoolWeek';
import BreakCard, { UsualWeekNote } from '../BreakCard';

const WINTER: Break = {
  from: '2026-12-11',
  to: '2027-01-18',
  reason: 'Winter break',
  backOn: '2027-01-19',
};
const SUMMER: Break = {
  from: '2027-05-17',
  to: '2027-07-30',
  reason: 'Classes are over',
  backOn: null,
};

const at = (local: string) => vi.setSystemTime(new Date(local));

function renderCard(onBreak: Break, name?: string) {
  const onShowClasses = vi.fn();
  const { container } = render(<BreakCard onBreak={onBreak} onShowClasses={onShowClasses} name={name} />);
  /** The numbers in the row of days, past ones included. */
  const days = () => Array.from(container.querySelectorAll('.tabular-nums')).map((el) => el.textContent);
  return { container, onShowClasses, days };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('BreakCard', () => {
  it('says why, when classes start again and how long that is', () => {
    at('2026-12-29T10:30:00');
    const { onShowClasses } = renderCard(WINTER);

    expect(screen.getByRole('heading', { name: 'Winter break' })).toBeDefined();
    expect(screen.getByText('Classes start again Tue, Jan 19.')).toBeDefined();
    expect(screen.getByText('21 days to go.')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'See my classes' }));
    expect(onShowClasses).toHaveBeenCalledTimes(1);
  });

  it('is about a friend when it has a name', () => {
    at('2026-12-29T10:30:00');
    renderCard(WINTER, 'Amelie');
    expect(screen.getByText('Amelie’s classes start again Tue, Jan 19.')).toBeDefined();
    expect(screen.getByRole('button', { name: 'See their classes' })).toBeDefined();
  });

  it('makes no promise when the calendar has no return date', () => {
    at('2027-05-20T10:30:00');
    const { days } = renderCard(SUMMER);
    expect(screen.getByText('Next term’s dates aren’t in yet.')).toBeDefined();
    expect(screen.queryByText(/to go/)).toBeNull();
    expect(days()).toEqual([]);
  });

  it('draws the school days left, from this Monday to the first day back', () => {
    at('2026-12-29T10:30:00');
    expect(renderCard(WINTER).days()).toEqual([
      '28', '29', '30', '31', '1',
      '4', '5', '6', '7', '8',
      '11', '12', '13', '14', '15',
      '18', '19',
    ]);
  });

  it('starts from the coming Monday on a weekend', () => {
    at('2027-01-10T10:30:00');
    expect(renderCard(WINTER).days()).toEqual(['11', '12', '13', '14', '15', '18', '19']);
  });

  it('leaves the days out when there are too many to take in', () => {
    at('2027-05-20T10:30:00');
    const { days } = renderCard({ ...SUMMER, backOn: '2027-08-23' });
    expect(days()).toEqual([]);
    expect(screen.getByText('Classes start again Mon, Aug 23.')).toBeDefined();
    expect(screen.getByText('95 days to go.')).toBeDefined();
  });

  it('counts down at midnight while it is open', () => {
    at('2027-01-17T23:59:30');
    renderCard(WINTER);
    expect(screen.getByText('2 days to go.')).toBeDefined();

    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(screen.getByText('1 day to go.')).toBeDefined();
  });

  it('never counts to zero or below', () => {
    at('2027-01-19T00:00:10');
    const { days } = renderCard(WINTER);
    expect(screen.queryByText(/to go/)).toBeNull();
    expect(days()).toEqual([]);
  });
});

describe('UsualWeekNote', () => {
  it('says the classes below are not on, and leads back', () => {
    const onBack = vi.fn();
    render(<UsualWeekNote onBreak={WINTER} onBack={onBack} />);
    expect(screen.getByText('No classes until Tue, Jan 19.')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Back to break' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('gives the reason when there is no return date', () => {
    render(<UsualWeekNote onBreak={SUMMER} onBack={() => {}} />);
    expect(screen.getByText('Classes are over.')).toBeDefined();
  });
});

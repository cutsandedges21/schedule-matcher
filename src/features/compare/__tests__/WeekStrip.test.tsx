// @vitest-environment jsdom
// src/features/compare/__tests__/WeekStrip.test.tsx
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import WeekStrip from '../WeekStrip';

afterEach(cleanup);

const FREE = {
  1: [{ start: 480, end: 1320 }],
  2: [{ start: 480, end: 570 }, { start: 990, end: 1320 }],
  3: [],
  4: [{ start: 840, end: 900 }],
  5: [{ start: 840, end: 885 }],
};

function renderStrip(selected = 2, onSelect = vi.fn()) {
  render(<WeekStrip days={[1, 2, 3, 4, 5]} freeByDay={FREE} selected={selected} onSelect={onSelect} />);
  return onSelect;
}

describe('WeekStrip', () => {
  it('says each day by name and how much time is shared', () => {
    renderStrip();
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual([
      'Monday, free together all day',
      'Tuesday, 7 hours free together',
      'Wednesday, no shared free time',
      'Thursday, 1 hour free together',
      'Friday, 45 minutes free together',
    ]);
  });

  it('marks the selected day and reports a tap on another', () => {
    const onSelect = renderStrip();
    expect(screen.getByRole('button', { name: /^Tuesday/ }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: /^Thursday/ }).getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: /^Thursday/ }));
    expect(onSelect).toHaveBeenCalledWith(4);
  });

  it('copes with a day nobody worked out and a selected day that is not shown', () => {
    render(<WeekStrip days={[1, 2]} freeByDay={{ 1: FREE[1] }} selected={6} onSelect={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Tuesday, no shared free time' })).toBeDefined();
    expect(screen.queryByRole('button', { pressed: true })).toBeNull();
  });
});

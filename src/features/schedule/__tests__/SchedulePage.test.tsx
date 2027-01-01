// @vitest-environment jsdom
// src/features/schedule/__tests__/SchedulePage.test.tsx
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { act, render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { buildWeek, type Break } from '@/domain/schoolWeek';
import type { Standing } from '@/domain/classTerms';
import type { ClassMeeting } from '@/domain/types';
import type { Coursework } from '@/features/coursework/api';

/**
 * Covers the edit-mode behaviour from the plan's Task 6 browser checklist.
 * The visual question the spec left open — how the week grid reads at half
 * width — is a rendering concern jsdom cannot answer and stays a manual check.
 *
 * `useSchedule` is mocked at the module boundary so these tests exercise the
 * page's own state machine (draft, baseline, dirty, save) rather than Supabase.
 * ScheduleGrid renders for real, so the live preview assertions also cover
 * `extractedToPreviewMeetings`.
 */

const saveSchedule = vi.fn();
const reload = vi.fn();
let currentClasses: ClassMeeting[] = [];
let loadError: string | null = null;
let onBreak: Break | null = null;
let calendarLoading = false;
let standing: Standing = { kind: 'shown', startsOn: null };

vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({
    session: { user: { id: 'user-1' } },
    profile: { username: 'sam' },
  }),
}));

vi.mock('../useSchedule', () => ({
  useSchedule: () => ({ classes: currentClasses, loading: false, error: loadError, reload }),
  saveSchedule: (next: unknown) => saveSchedule(next),
}));

// An ordinary week, so these tests see every class unless they set a break.
vi.mock('../useSchoolWeek', () => ({
  useSchoolWeek: () => ({
    today: '2027-02-01',
    week: buildWeek('2027-02-01', []),
    onBreak,
    standing,
    loading: calendarLoading,
  }),
}));

let omnivox: Coursework | null = null;
vi.mock('@/features/school/useMyTerms', () => ({ useMyTerms: () => ({ terms: [], ownCollege: true, loading: false }) }));
vi.mock('@/features/coursework/api', () => ({ useCoursework: () => ({ data: omnivox, loading: false, error: null }) }));

const { default: SchedulePage } = await import('../SchedulePage');

function meeting(over: Partial<ClassMeeting> = {}): ClassMeeting {
  return {
    id: 'c1',
    name: 'BIO 101',
    instructor: null,
    room: null,
    courseCode: null,
    section: null,
    days: [1],
    startMinute: 600,
    endMinute: 650,
    color: 'indigo',
    ...over,
  };
}

function page(state?: { showClasses: boolean }) {
  return (
    <MemoryRouter initialEntries={[{ pathname: '/schedule', state }]}>
      <SchedulePage />
    </MemoryRouter>
  );
}

function renderPage(state?: { showClasses: boolean }) {
  return render(page(state));
}

/**
 * The desktop week grid is `hidden lg:flex`, so scope queries to it — and to
 * blocks within it, since the weekday header row above the columns is styled
 * the same way as a block's name and would otherwise be counted as one.
 */
function desktopBlockNames(): string[] {
  return Array.from(
    document.querySelectorAll('.lg\\:flex [data-class-block] .font-semibold')
  ).map((el) => el.textContent ?? '');
}

beforeEach(() => {
  // jsdom has no matchMedia. These tests cover the desktop editor, so report
  // a match for the `lg` breakpoint; MobileEditor has its own test file.
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));

  currentClasses = [meeting()];
  loadError = null;
  onBreak = null;
  calendarLoading = false;
  standing = { kind: 'shown', startsOn: null };
  saveSchedule.mockReset().mockResolvedValue(undefined);
  reload.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('SchedulePage edit mode', () => {
  it('offers Edit when a schedule exists', () => {
    renderPage();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeDefined();
  });

  it('offers no Edit button when there is no schedule', () => {
    currentClasses = [];
    renderPage();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
  });

  it('swaps to the editor, pre-filled with the saved schedule', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));

    expect(screen.getByRole('heading', { name: 'Edit schedule' })).toBeDefined();
    expect((screen.getByDisplayValue('BIO 101') as HTMLInputElement).value).toBe('BIO 101');
  });

  it('updates the grid live as a class is renamed', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));

    expect(desktopBlockNames()).toContain('BIO 101');

    fireEvent.change(screen.getByDisplayValue('BIO 101'), { target: { value: 'MATH 220' } });

    expect(desktopBlockNames()).toContain('MATH 220');
    expect(desktopBlockNames()).not.toContain('BIO 101');
  });

  it('drops the block from the grid when a class is removed', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove class' }));

    expect(desktopBlockNames()).toHaveLength(0);
  });

  it('leaves edit mode with no prompt when nothing changed', () => {
    const confirm = vi.fn(() => true);
    vi.stubGlobal('confirm', confirm);

    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(confirm).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'My schedule' })).toBeDefined();
  });

  it('prompts before discarding real changes, and stays put when declined', () => {
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);

    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByDisplayValue('BIO 101'), { target: { value: 'BIO 102' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(confirm).toHaveBeenCalledTimes(1);
    // Still editing, and the edit survived the declined discard.
    expect(screen.getByRole('heading', { name: 'Edit schedule' })).toBeDefined();
    expect((screen.getByDisplayValue('BIO 102') as HTMLInputElement).value).toBe('BIO 102');
  });

  it('discards and exits when the prompt is accepted', () => {
    vi.stubGlobal('confirm', vi.fn(() => true));

    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByDisplayValue('BIO 101'), { target: { value: 'BIO 102' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.getByRole('heading', { name: 'My schedule' })).toBeDefined();
  });

  it('saves the edited draft, reloads, and returns to the schedule', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByDisplayValue('BIO 101'), { target: { value: 'BIO 102' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(screen.getByRole('heading', { name: 'My schedule' })).toBeDefined());

    expect(saveSchedule).toHaveBeenCalledTimes(1);
    expect(saveSchedule.mock.calls[0][0][0].name).toBe('BIO 102');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('keeps the draft and shows the reason when saving fails', async () => {
    saveSchedule.mockRejectedValue(new Error('Could not save your schedule. Nothing was changed.'));

    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByDisplayValue('BIO 101'), { target: { value: 'BIO 102' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(screen.getByText('Could not save your schedule. Nothing was changed.')).toBeDefined()
    );

    // Still in the editor, edit intact — a failed save changed nothing.
    expect(screen.getByRole('heading', { name: 'Edit schedule' })).toBeDefined();
    expect((screen.getByDisplayValue('BIO 102') as HTMLInputElement).value).toBe('BIO 102');
  });

  it('blocks saving a schedule emptied of every class', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove class' }));

    expect((screen.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

/**
 * `beforeunload` is cancelled by calling preventDefault, so asking whether the
 * browser would warn is asking whether a dispatched cancelable event comes
 * back defaultPrevented.
 */
function unloadWouldWarn(): boolean {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

describe('SchedulePage unsaved-changes warning', () => {
  it('does not warn when not editing', () => {
    renderPage();
    expect(unloadWouldWarn()).toBe(false);
  });

  it('does not warn in edit mode before anything is changed', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));

    expect(unloadWouldWarn()).toBe(false);
  });

  it('warns once edits are unsaved', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByDisplayValue('BIO 101'), { target: { value: 'BIO 102' } });

    expect(unloadWouldWarn()).toBe(true);
  });

  it('stops warning after a successful save', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByDisplayValue('BIO 101'), { target: { value: 'BIO 102' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(screen.getByRole('heading', { name: 'My schedule' })).toBeDefined());

    // A listener left registered here would warn on every page close for the
    // rest of the session. It goes just after the page is drawn, so wait for it.
    await waitFor(() => expect(unloadWouldWarn()).toBe(false));
  });

  it('stops warning after edits are discarded', () => {
    vi.stubGlobal('confirm', vi.fn(() => true));

    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByDisplayValue('BIO 101'), { target: { value: 'BIO 102' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(unloadWouldWarn()).toBe(false);
  });
});

const WINTER: Break = {
  from: '2026-12-11',
  to: '2027-01-18',
  reason: 'Winter break',
  backOn: '2027-01-19',
};

const breakCard = () => screen.queryByRole('heading', { name: 'Winter break' });
const button = (name: string) => screen.getByRole('button', { name });

describe('SchedulePage on a break', () => {
  beforeEach(() => {
    onBreak = WINTER;
  });

  it('shows the break instead of the timetable', () => {
    renderPage();
    expect(breakCard()).not.toBeNull();
    expect(desktopBlockNames()).toEqual([]);
  });

  it('shows the usual classes when asked, and goes back', () => {
    renderPage();
    fireEvent.click(button('See my classes'));
    expect(breakCard()).toBeNull();
    expect(desktopBlockNames()).toEqual(['BIO 101']);
    expect(screen.getByText('No classes until Tue, Jan 19.')).toBeDefined();

    fireEvent.click(button('Back to break'));
    expect(breakCard()).not.toBeNull();
    expect(desktopBlockNames()).toEqual([]);
  });

  it('edits the full timetable, and cancelling returns to the break', () => {
    renderPage();
    fireEvent.click(button('Edit'));
    expect(desktopBlockNames()).toEqual(['BIO 101']);

    fireEvent.click(button('Cancel'));
    expect(breakCard()).not.toBeNull();
  });

  it('lands on the classes after an edit is saved', async () => {
    renderPage();
    fireEvent.click(button('Edit'));
    fireEvent.click(button('Save changes'));

    await waitFor(() => expect(screen.getByRole('heading', { name: 'My schedule' })).toBeDefined());
    expect(breakCard()).toBeNull();
    expect(desktopBlockNames()).toEqual(['BIO 101']);
  });

  it('lands on the classes after an upload', () => {
    renderPage({ showClasses: true });
    expect(breakCard()).toBeNull();
    expect(desktopBlockNames()).toEqual(['BIO 101']);
    expect(button('Back to break')).toBeDefined();
  });

  it('still asks for classes when there are none', () => {
    currentClasses = [];
    renderPage();
    expect(breakCard()).toBeNull();
    expect(screen.getByRole('heading', { name: 'Add your classes' })).toBeDefined();
  });
});

describe('SchedulePage while the calendar loads', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    calendarLoading = true;
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const wait = (ms: number) =>
    act(() => {
      vi.advanceTimersByTime(ms);
    });

  it('holds the classes back, so a break does not start with a flash of them', () => {
    const { rerender } = renderPage();
    expect(screen.getByText('Loading your schedule')).toBeDefined();
    expect(desktopBlockNames()).toEqual([]);

    calendarLoading = false;
    onBreak = WINTER;
    rerender(page());
    expect(breakCard()).not.toBeNull();
  });

  it('shows the classes after two seconds, and a late answer leaves them there', () => {
    const { rerender } = renderPage();
    wait(1999);
    expect(desktopBlockNames()).toEqual([]);
    wait(1);
    expect(desktopBlockNames()).toEqual(['BIO 101']);

    calendarLoading = false;
    onBreak = WINTER;
    rerender(page());
    expect(desktopBlockNames()).toEqual(['BIO 101']);
    expect(breakCard()).toBeNull();
    expect(button('Back to break')).toBeDefined();
  });

  it('does not wait when there are no classes to hold back', () => {
    currentClasses = [];
    renderPage();
    expect(screen.getByRole('heading', { name: 'Add your classes' })).toBeDefined();
  });
});

describe('SchedulePage when the classes fail to load', () => {
  it('says so, without inviting the student to add them again', () => {
    currentClasses = [];
    loadError = 'Could not load your schedule.';
    renderPage();
    expect(screen.getByText('Could not load your schedule.')).toBeDefined();
    expect(screen.queryByRole('heading', { name: 'Add your classes' })).toBeNull();
  });
});

describe('with Omnivox', () => {
  const found = (over: object = {}): Coursework => ({
    sync: { status: 'ok', lastOkAt: 1, hidden: [] },
    items: [],
    schedule: { term: '20271', missed: 0, classes: [{ name: 'BIO 101', instructor: null, room: null, courseCode: null, section: null, days: [1], startMinute: 600, endMinute: 650, ...over }] },
  });
  const links = () => screen.getAllByRole('link').map((a) => a.getAttribute('href'));
  beforeEach(() => {
    currentClasses = [];
    loadError = null;
    onBreak = null;
  });
  afterEach(() => {
    cleanup();
    omnivox = null;
  });

  it('a screenshot is the backup, and the only way for everybody else', () => {
    omnivox = { ...found(), schedule: null };
    renderPage();
    expect(links().slice(0, 2)).toEqual(['/coursework/connect', '/upload']);
    expect(screen.getByRole('link', { name: 'Upload a screenshot instead' })).toBeDefined();
    cleanup();
    omnivox = null;
    renderPage();
    expect(links()).not.toContain('/coursework/connect');
    expect(screen.getByRole('link', { name: 'Upload a screenshot' })).toBeDefined();
  });

  it('offers the classes that came in, and is quiet once they are the same', () => {
    omnivox = found();
    renderPage();
    expect(links()).toContain('/schedule/omnivox');
    expect(screen.getByText('Your Winter 2027 classes are here')).toBeDefined();
    cleanup();
    currentClasses = [meeting()];
    renderPage();
    expect(links()).not.toContain('/schedule/omnivox');
    cleanup();
    omnivox = found({ days: [2] });
    renderPage();
    expect(screen.getByText('Omnivox has a Winter 2027 schedule for you')).toBeDefined();
  });
});

describe('SchedulePage between two semesters', () => {
  beforeEach(() => {
    onBreak = WINTER;
  });
  const OLD: Standing = { kind: 'old', from: '2027-01-15', due: false };

  it('has no way to last semester’s classes, not even after an upload', () => {
    standing = OLD;
    renderPage({ showClasses: true });
    expect(breakCard()).not.toBeNull();
    expect(desktopBlockNames()).toEqual([]);
    expect(screen.queryByRole('button', { name: 'See my classes' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.getByText('Add your new schedule any time. It shows here from Fri, Jan 15.')).toBeDefined();
  });

  it('says new classes are saved and when they show, and lets them be fixed', () => {
    standing = { kind: 'waiting', from: '2027-01-15' };
    renderPage({ showClasses: true });
    expect(desktopBlockNames()).toEqual([]);
    expect(screen.getByText('Your new classes are saved. They show here from Fri, Jan 15.')).toBeDefined();
    expect(button('Edit')).toBeDefined();
  });

  it('shows new classes a few days before they start', () => {
    standing = { kind: 'shown', startsOn: '2027-01-19' };
    renderPage();
    expect(desktopBlockNames()).toEqual(['BIO 101']);
    expect(screen.getByText('No classes until Tue, Jan 19.')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Back to break' })).toBeNull();
  });

  it('asks for the new ones once they are due', () => {
    standing = { kind: 'old', from: null, due: true };
    onBreak = null;
    renderPage();
    expect(desktopBlockNames()).toEqual([]);
    expect(screen.getByRole('heading', { name: 'Add your new classes' })).toBeDefined();
  });

  it('takes the classes away when a slow calendar says the semester is over', () => {
    vi.useFakeTimers();
    calendarLoading = true;
    onBreak = null;
    const { rerender } = renderPage();
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    calendarLoading = false;
    onBreak = WINTER;
    standing = OLD;
    rerender(page());
    vi.useRealTimers();
    expect(desktopBlockNames()).toEqual([]);
  });
});

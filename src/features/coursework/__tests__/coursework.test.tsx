// @vitest-environment jsdom
// src/features/coursework/__tests__/coursework.test.tsx
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CourseworkItem } from '@/domain/coursework';
import type { ClassMeeting } from '@/domain/types';
import type { Coursework } from '../api';

const NOW = Date.parse('2027-02-17T15:00:00Z');
const HOUR = 3_600_000;
const ZONE = 'America/Toronto';

let answer: () => Promise<Coursework | null>;
const setDone = vi.fn();
const showWhat = vi.fn();
const disconnect = vi.fn();
vi.mock('../api', async () => {
  const { useAsyncData } = await import('@/lib/useAsyncData');
  return {
    useCoursework: () => useAsyncData(() => answer(), [], 'Could not load your tests and due dates.'),
    setCourseworkDone: (...args: unknown[]) => setDone(...args),
    loadCoursework: () => answer(),
    showCoursework: (...args: unknown[]) => showWhat(...args),
    disconnectCoursework: () => disconnect(),
  };
});
const calculus: ClassMeeting = {
  id: 'c', name: 'Calculus 2', instructor: null, room: null, courseCode: '201-NYB-RE', section: '1',
  days: [1], startMinute: 600, endMinute: 700, color: 'rose',
};
vi.mock('@/features/schedule/useSchedule', () => ({ useSchedule: () => ({ classes: [calculus] }) }));
vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ session: { user: { id: 'u1' } } }) }));
vi.mock('@/domain/zonedTime', async (original) => ({
  ...(await original<typeof import('@/domain/zonedTime')>()),
  browserTimeZone: () => ZONE,
}));

const { default: CourseworkPage } = await import('../CourseworkPage');
const { default: CourseworkSection } = await import('../CourseworkSection');
const { ToastProvider } = await import('@/components/Toast');

const item = (title: string, due: string, over: Partial<CourseworkItem> = {}): CourseworkItem => ({
  id: title, kind: 'test', title, courseName: 'CALCULUS II', courseCode: '201NYBRE', section: '00001',
  dueAt: Date.parse(due), allDay: false, doneAt: null, ...over,
});
const club = (title: string, due: string) => item(title, due, { kind: 'event', courseName: 'Film club', courseCode: null, section: null });
const has = (items: CourseworkItem[], sync: Partial<Coursework['sync']> = {}): (() => Promise<Coursework>) =>
  async () => ({ sync: { status: 'ok', lastOkAt: NOW - 2 * HOUR, hidden: ['event', 'calendar'], ...sync }, items, schedule: null });

const page = () =>
  act(async () => {
    render(
      <MemoryRouter initialEntries={['/coursework']}>
        <ToastProvider>
          <Routes>
            <Route path="/coursework" element={<CourseworkPage />} />
            <Route path="/" element={<p>Home</p>} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>,
    );
  });
const home = async () => {
  let shown!: ReturnType<typeof render>;
  await act(async () => {
    shown = render(
      <MemoryRouter>
        <CourseworkSection classes={[calculus]} now={NOW} zone={ZONE} />
      </MemoryRouter>,
    );
  });
  return shown.container;
};
/** The button on Home that opens the page. */
const way = () => screen.getByRole('link', { name: /^Tests and due dates/ });
const press = (name: string | RegExp) => act(async () => void fireEvent.click(screen.getByRole('button', { name })));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  setDone.mockResolvedValue(undefined);
  showWhat.mockResolvedValue(undefined);
  disconnect.mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('on Home', () => {
  it('shows the next four, with the class as the student named it', async () => {
    const days = ['17', '18', '22', '23', '24'];
    answer = has([...days].reverse().map((d) => item(`Test ${d}`, `2027-02-${d}T20:00:00Z`)));
    await home();
    const rows = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(rows).toEqual([
      expect.stringMatching(/Test 17Calculus 2Today/),
      expect.stringMatching(/Test 18Calculus 2Tomorrow/),
      expect.stringMatching(/Test 22Calculus 2in 5 days/),
      expect.stringMatching(/Test 23Calculus 2in 6 days/),
    ]);
    expect(way().textContent).toBe('Tests and due dates5 coming up');
  });

  it('is yellow for tomorrow, grey later, and never lime', async () => {
    answer = has([item('Soon', '2027-02-18T20:00:00Z'), item('Far', '2027-02-22T20:00:00Z')]);
    const box = await home();
    expect(screen.getByText('Tomorrow').className).toContain('bg-butter');
    expect(screen.getByText('in 5 days').className).toContain('bg-raised');
    expect(box.innerHTML).not.toMatch(/bg-free|text-free/);
  });

  it.each([
    ['a student who does not have it', async () => null],
    ['a failure', async () => Promise.reject(new Error('offline'))],
  ])('is not there at all with %s', async (_, load) => {
    answer = load;
    expect((await home()).innerHTML).toBe('');
  });

  it.each([
    ['nothing coming up', has([item('Old', '2027-02-01T20:00:00Z')])],
    ['an hour to go before the next update', has([], { lastOkAt: NOW - (7 * 24 - 1) * HOUR })],
    ['nothing to do, only events', has([club('Movie night', '2027-02-18T20:00:00Z')], { hidden: [] })],
    ['homework only, and that is hidden', has([item('WeBWorK 3', '2027-02-18T20:00:00Z')], { hidden: ['homework'] })],
  ])('is only the button to the page with %s', async (_, load) => {
    answer = load;
    await home();
    expect(screen.getAllByRole('link')).toEqual([way()]);
    expect(way().getAttribute('href')).toBe('/coursework');
    expect(way().textContent).toBe('Tests and due datesNothing due soon');
  });
});

describe('when it is time for an update', () => {
  const WEEK = { lastOkAt: NOW - 7 * 24 * HOUR };
  const updates = () => screen.getAllByRole('link').filter((a) => a.getAttribute('href') === '/coursework/connect');

  it('Home suggests one, under what is coming up or alone', async () => {
    answer = has([item('Quiz', '2027-02-19T15:30:00Z')], WEEK);
    await home();
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([expect.stringMatching(/Quiz/), expect.stringMatching(/Time to check Omnivox again/)]);
    expect(updates()).toHaveLength(1);
    cleanup();
    answer = has([], WEEK);
    await home();
    expect(updates()).toHaveLength(1);
  });

  it('the page counts down, and offers an update the whole time', async () => {
    for (const [hours, words] of [[2, 'Check again in 7 days'], [6 * 24 + 2, 'Check again in 1 day'], [7 * 24, 'Time to check Omnivox again']] as const) {
      answer = has([item('Quiz', '2027-02-19T15:30:00Z')], { lastOkAt: NOW - hours * HOUR });
      await page();
      expect(screen.getByText(words)).toBeDefined();
      expect(updates().map((a) => a.textContent)).toEqual(['Update now']);
      cleanup();
    }
  });

});

describe('before anything is added', () => {
  it('Home offers to log in, and nothing else', async () => {
    answer = has([], { lastOkAt: null });
    await home();
    expect(screen.getByRole('link', { name: /Connect Omnivox.*Log in/ }).getAttribute('href')).toBe('/coursework/connect');
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('the page offers it too, and has nothing to remove', async () => {
    answer = has([], { lastOkAt: null });
    await page();
    expect(screen.getByRole('link', { name: 'Connect Omnivox' }).getAttribute('href')).toBe('/coursework/connect');
    expect(screen.queryByRole('button', { name: /Remove/ })).toBeNull();
  });
});

describe('the page', () => {
  it('groups by week and says how fresh it is', async () => {
    answer = has([
      item('Quiz', '2027-02-19T15:30:00Z'),
      item('Essay', '2027-02-23T04:59:00Z', { kind: 'assignment' }),
      item('Final', '2027-05-12T04:00:00Z', { allDay: true }),
    ]);
    await page();
    expect(screen.getByText('From Omnivox. Updated 2 h ago.')).toBeDefined();
    expect(screen.getByText(/Check your course outline too/)).toBeDefined();
    const group = (name: string) => screen.getByRole('heading', { name }).closest('section')!;
    expect(within(group('This week')).getByRole('button').textContent).toContain('10:30 AM · Calculus 2');
    expect(within(group('Next week')).getByRole('button').textContent).toContain('Essay');
    // All day: a date and no hour.
    expect(within(group('Later')).getByRole('button', { name: /Final/ }).textContent).toMatch(/FinalCalculus 2May/);
  });

  it('ticks one off, moves it to the closed Done group, and can undo it', async () => {
    answer = has([item('Quiz', '2027-02-19T15:30:00Z')]);
    await page();
    await press(/Quiz/);
    expect(setDone).not.toHaveBeenCalled();
    await press('Mark as done');
    expect(setDone).toHaveBeenLastCalledWith('Quiz', NOW);
    expect(screen.getByText('Nothing coming up.')).toBeDefined();
    expect(screen.getByText('1 finished').closest('details')?.open).toBe(false);

    await press('Undo');
    expect(setDone).toHaveBeenLastCalledWith('Quiz', null);
    expect(screen.queryByText('1 finished')).toBeNull();
    expect(screen.getByText('Quiz').className).not.toContain('line-through');
  });

  it('opens one to the whole name and class, and shuts it again', async () => {
    const long = 'Group work on the second half of the course, with the written part';
    answer = has([item(long, '2027-02-19T15:30:00Z'), item('Final', '2027-05-12T04:00:00Z', { allDay: true })]);
    await page();
    const name = () => screen.getByText(long).parentElement!;
    expect(name().className).toContain('truncate');
    expect(screen.queryByRole('button', { name: 'Mark as done' })).toBeNull();

    await press(/Group work/);
    expect(screen.getByRole('button', { name: /Group work/ }).getAttribute('aria-expanded')).toBe('true');
    expect(name().className).not.toContain('truncate');
    expect(name().closest('li')!.textContent).toBe(`Fri19${long}10:30 AM · Calculus 2in 2 daysMark as done`);
    // Only the one that was tapped.
    expect(screen.getByText('Final').parentElement!.className).toContain('truncate');

    await press(/Group work/);
    expect(name().className).toContain('truncate');
    // The date is said once, on the left.
    await press(/Final/);
    expect(screen.getByText('Final').closest('li')!.textContent).toBe('Wed12FinalCalculus 2MayMark as done');
  });

  it('folds Later like Previous, and says when it is empty', async () => {
    answer = has([item('Quiz', '2027-02-19T15:30:00Z'), item('Final', '2027-05-12T04:00:00Z', { allDay: true })]);
    await page();
    const heading = () => screen.getByRole('button', { name: 'Later' });
    expect(heading().getAttribute('aria-expanded')).toBe('true');
    await press('Later');
    expect(heading().getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('Final')).toBeNull();
    // This week stays.
    expect(screen.getByText('Quiz')).toBeDefined();
    await press('Later');
    expect(screen.getByText('Final')).toBeDefined();

    cleanup();
    answer = has([item('Quiz', '2027-02-19T15:30:00Z')]);
    await page();
    expect(screen.getByText('Nothing later.')).toBeDefined();
  });

  it('puts it back when it could not be saved', async () => {
    answer = has([item('Quiz', '2027-02-19T15:30:00Z')]);
    setDone.mockRejectedValue(new Error('Could not save that. Try again.'));
    await page();
    await press(/Quiz/);
    await press('Mark as done');
    expect(screen.getByText('Quiz').className).not.toContain('line-through');
    expect(screen.getByText('Could not save that. Try again.')).toBeDefined();
  });

  it.each([
    ['a week past the last screenshot', { source: 'screenshot' as const, lastOkAt: NOW - 8 * 24 * HOUR }, /Time to check Omnivox again/],
    ['not updated yet', { lastOkAt: null }, /Nothing added yet/],
    ['not readable the first time', { lastOkAt: null, status: 'error' as const }, /could not read your dates/],
    ['not readable this time', { status: 'error' as const }, /last update did not work/],
  ])('says when it is %s, and keeps the list', async (_, sync, message) => {
    answer = has([item('Quiz', '2027-02-19T15:30:00Z')], sync);
    await page();
    expect(screen.getByText(message)).toBeDefined();
    expect(screen.getByRole('button', { name: /Quiz/ })).toBeDefined();
  });

  it('says so when it cannot load', async () => {
    answer = async () => Promise.reject(new Error('offline'));
    await page();
    expect(screen.getByText('offline')).toBeDefined();
  });

  it('does not exist for a student who does not have it', async () => {
    answer = async () => null;
    await page();
    expect(screen.queryByText(/Omnivox/)).toBeNull();
    expect(screen.queryByText('Tests and due dates')).toBeNull();
  });

  it('keeps the last two weeks under Previous, shut, and only to read', async () => {
    answer = has([
      item('Essay', '2027-02-16T04:59:00Z', { kind: 'assignment' }),
      item('Quiz 1', '2027-02-09T15:30:00Z', { doneAt: NOW - 200 * HOUR }),
      item('Long ago', '2027-02-01T15:30:00Z'),
    ]);
    await page();
    const drawer = screen.getByText('Previous').closest('details')!;
    expect(drawer.open).toBe(false);
    expect(within(drawer).getByText('Last 2 weeks')).toBeDefined();
    expect(within(drawer).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Tue9Quiz 110:30 AM · Calculus 2Done',
      'Mon15Essay11:59 PM · Calculus 22 days ago',
    ]);
    // Opens to read, with nothing to mark.
    await press(/Essay/);
    expect(within(drawer).getByRole('button', { name: /Essay/ }).getAttribute('aria-expanded')).toBe('true');
    expect(within(drawer).queryByRole('button', { name: /^(Mark as done|Not done yet)$/ })).toBeNull();
    // Ticked and over: under Previous, not under Done as well.
    expect(screen.queryByText('1 finished')).toBeNull();
    expect(screen.getByText('Nothing coming up.')).toBeDefined();
  });

  it('says when nothing was due, and has no Previous before the first update', async () => {
    answer = has([]);
    await page();
    expect(screen.getByText('Nothing in the last 2 weeks.')).toBeDefined();
    cleanup();
    answer = has([], { lastOkAt: null });
    await page();
    expect(screen.queryByText('Previous')).toBeNull();
    expect(screen.queryByRole('group', { name: 'What to show' })).toBeNull();
  });
});

it('offers new class times from Omnivox, and not the ones that are there already', async () => {
  const lesson = { name: 'CALCULUS II', instructor: null, room: null, courseCode: '201NYBRE', section: '1', days: [1], startMinute: 600, endMinute: 700 };
  const withSchedule = (over: object) => async () => ({ ...(await has([])()), schedule: { term: '20271', missed: 0, classes: [{ ...lesson, ...over }] } });
  answer = withSchedule({});
  await page();
  expect(screen.queryByRole('link', { name: /schedule for you/ })).toBeNull();
  cleanup();
  answer = withSchedule({ days: [2] });
  await page();
  expect(screen.getByRole('link', { name: /Omnivox has a Winter 2027 schedule for you/ }).getAttribute('href')).toBe('/schedule/omnivox');
});

describe('what to show', () => {
  const pill = (name: string) => within(screen.getByRole('group', { name: 'What to show' })).getByRole('button', { name });
  const isOn = (name: string) => pill(name).getAttribute('aria-pressed') === 'true';
  const flip = (name: string) => act(async () => void fireEvent.click(pill(name)));
  const quiz = item('Quiz', '2027-02-19T15:30:00Z');
  const homework = item('WeBWorK 3', '2027-02-20T15:30:00Z');
  const movie = club('Movie night', '2027-02-18T23:00:00Z');

  it('starts with the work for a class, and has a switch for each sort', async () => {
    answer = has([quiz]);
    await page();
    const names = within(screen.getByRole('group', { name: 'What to show' })).getAllByRole('button').map((b) => b.textContent!);
    expect(names).toEqual(['Tests', 'Homework', 'Assignments', 'Community', 'Calendar']);
    expect(names.filter(isOn)).toEqual(['Tests', 'Homework', 'Assignments']);
  });

  it('hides one sort everywhere, Previous too, and shows it again without asking the server for it', async () => {
    answer = has([quiz, homework, item('WeBWorK 1', '2027-02-10T15:30:00Z'), item('Old quiz', '2027-02-09T15:30:00Z')]);
    await page();
    await flip('Homework');
    expect(showWhat).toHaveBeenLastCalledWith('homework', false);
    expect(screen.queryByText(/WeBWorK/)).toBeNull();
    expect(screen.getByText('Quiz')).toBeDefined();
    expect(screen.getByText('Old quiz')).toBeDefined();
    await flip('Homework');
    expect(showWhat).toHaveBeenLastCalledWith('homework', true);
    expect(screen.getAllByText(/WeBWorK/)).toHaveLength(2);
  });

  it('shows community events at once under the name of the community, with nothing to tick, however often it is switched', async () => {
    answer = has([quiz, movie], { hidden: ['event'] });
    await page();
    expect(screen.queryByText('Movie night')).toBeNull();
    // From here on the server is not asked for anything.
    answer = async () => {
      throw new Error('asked again');
    };
    for (const on of [true, false, true]) {
      await flip('Community');
      expect(showWhat).toHaveBeenLastCalledWith('event', on);
      expect(screen.queryByText('Movie night') !== null).toBe(on);
    }
    const row = screen.getByText('Movie night').closest('li')!;
    expect(row.textContent).toContain('6:00 PM · Film club');
    await press(/Movie night/);
    expect(within(row).getByText('Tomorrow')).toBeDefined();
    expect(within(row).queryByRole('button', { name: /^(Mark as done|Not done yet)$/ })).toBeNull();
    expect(row.querySelector('.rounded-full.h-2')).toBeNull();
  });

  it('keeps a second switch that was tapped while the first was still being saved', async () => {
    answer = has([quiz, homework]);
    await page();
    let saved!: () => void;
    showWhat.mockReturnValueOnce(new Promise<void>((ok) => (saved = ok)));
    await flip('Community');
    await flip('Homework');
    await act(async () => saved());
    expect([isOn('Community'), isOn('Homework')]).toEqual([true, false]);
    expect(screen.queryByText('WeBWorK 3')).toBeNull();
  });

  it('puts it back when it could not be saved', async () => {
    answer = has([quiz, movie], { hidden: [] });
    let refuse!: (why: Error) => void;
    showWhat.mockReturnValue(new Promise((_, reject) => (refuse = reject)));
    await page();
    await flip('Community');
    expect(screen.queryByText('Movie night')).toBeNull();
    await act(async () => refuse(new Error('Could not save that. Try again.')));
    expect(screen.getByText('Movie night')).toBeDefined();
    expect(isOn('Community')).toBe(true);
    expect(screen.getByText('Could not save that. Try again.')).toBeDefined();
  });

  it('says when something is from the academic calendar, and does not ask to tick it', async () => {
    answer = has([item('Last day to drop', '2027-02-19T05:00:00Z', { kind: 'calendar', allDay: true, courseName: null, courseCode: null, section: null })], { hidden: [] });
    await page();
    expect(screen.getByText('Last day to drop').closest('li')!.textContent).toContain('Academic calendar');
    expect(screen.queryByText(/mark it done/)).toBeNull();
  });
});

describe('leaving', () => {
  it('removes everything, but only after asking', async () => {
    answer = has([item('Quiz', '2027-02-19T15:30:00Z')]);
    const ask = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    await page();
    await press('Remove my Omnivox data');
    expect(disconnect).not.toHaveBeenCalled();
    await press('Remove my Omnivox data');
    expect(disconnect).toHaveBeenCalledOnce();
    expect(ask).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Home')).toBeDefined();
  });
});

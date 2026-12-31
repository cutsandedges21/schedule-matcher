// @vitest-environment jsdom
// src/features/coursework/__tests__/connectCoursework.test.tsx
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClassMeeting } from '@/domain/types';
import type { Coursework } from '../api';

let mine: Coursework | null;
const startConnecting = vi.fn();
let after: Coursework | null;
vi.mock('../api', () => ({ useCoursework: () => ({ data: mine, loading: false, error: null }), startConnecting: () => startConnecting(), loadCoursework: async () => after }));
let classes: ClassMeeting[];
vi.mock('@/features/schedule/useSchedule', () => ({ useSchedule: () => ({ classes }) }));
vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ session: { user: { id: 'u1' } } }) }));
const { default: ConnectCourseworkPage } = await import('../ConnectCourseworkPage');
const { ToastProvider } = await import('@/components/Toast');

const BOX = 'https://connect.example';
const open = () =>
  render(
    <MemoryRouter initialEntries={['/coursework/connect']}>
      <ToastProvider>
        <Routes>
          <Route path="/coursework/connect" element={<ConnectCourseworkPage />} />
          <Route path="/coursework" element={<p>The list</p>} />
          <Route path="/schedule/omnivox" element={<p>Check your classes</p>} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>,
  );
const agree = () => act(async () => void fireEvent.click(screen.getByRole('button', { name: 'I agree, connect' })));
const frame = () => screen.getByTitle('Omnivox login') as HTMLIFrameElement;
const say = (data: unknown, origin = BOX, source: Window | null = frame().contentWindow) =>
  act(async () => void window.dispatchEvent(new MessageEvent('message', { data, origin, source })));

beforeEach(() => {
  mine = { sync: { status: 'ok', lastOkAt: null, hidden: [] }, items: [], schedule: null };
  after = mine;
  classes = [];
  startConnecting.mockResolvedValue({ url: BOX, ticket: 'the-ticket' });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it('asks first, has no password field of its own, and gives the ticket only to the box', async () => {
  const { container } = open();
  expect(startConnecting).not.toHaveBeenCalled();
  expect(screen.getByText(/never saved/)).toBeDefined();
  expect(screen.getByText(/Schedule Matcher is not liable for a breach there/)).toBeDefined();
  expect(document.body.textContent).not.toMatch(/\b(we|us|our)\b/i);
  await agree();
  expect(frame().src).toBe(`${BOX}/box`);
  expect(container.querySelector('input')).toBeNull();
  const post = vi.spyOn(frame().contentWindow!, 'postMessage').mockImplementation(() => {});
  await say({ omnivox: 'ready' }, 'https://evil.example');
  await say({ omnivox: 'ready' }, BOX, window);
  expect(post).not.toHaveBeenCalled();
  await say({ omnivox: 'ready' });
  expect(post).toHaveBeenCalledWith({ ticket: 'the-ticket', theme: 'dark' }, BOX);
});

it('goes to the list when it worked, and only the box can say so', async () => {
  open();
  await agree();
  await say({ omnivox: 'done' }, 'https://evil.example');
  expect(screen.queryByText('The list')).toBeNull();
  await say({ omnivox: 'done' });
  expect(await screen.findByText('The list')).toBeDefined();
});

describe('while Omnivox is busy', () => {
  const bar = () => screen.queryByRole('progressbar');
  const value = () => Number(bar()?.getAttribute('aria-valuenow'));
  /** The frame has to stay: the login lives in it. */
  const folded = () => frame().closest('[inert]') !== null;

  it('shows a bar from the first tap, for the login and for the reading, and the box in between', async () => {
    open();
    expect(bar()).toBeNull();
    await agree();
    expect(screen.getByText('Opening Omnivox…')).toBeDefined();
    expect(folded()).toBe(true);

    await say({ omnivox: 'asking' });
    expect(bar()).toBeNull();
    expect(folded()).toBe(false);

    await say({ omnivox: 'progress', step: 'check', ms: 6000, left: 20_000 });
    expect(screen.getByText('Logging you in…')).toBeDefined();
    expect(screen.getByText('About 20 seconds left')).toBeDefined();
    expect(value()).toBe(0);
    expect(folded()).toBe(true);

    await say({ omnivox: 'progress', step: 'week', ms: 3000, left: 9000 });
    expect(screen.getByText('Getting your class times…')).toBeDefined();
    await say({ omnivox: 'progress', step: 'save', ms: 'soon', left: null });
    expect(screen.getByText('Getting your class times…')).toBeDefined();

    await say({ omnivox: 'done', classes: 'read' });
    expect(value()).toBe(100);
    expect(await screen.findByText('The list')).toBeDefined();
  });

  it('goes away when it stops, so the reason can be read', async () => {
    open();
    await agree();
    await say({ omnivox: 'progress', step: 'check', ms: 6000, left: 6000 });
    await say({ omnivox: 'stopped' });
    expect(bar()).toBeNull();
    expect(folded()).toBe(false);
    expect(screen.getByRole('button', { name: 'Start again' })).toBeDefined();
  });
});

describe('after it worked', () => {
  const calculus = { name: 'Calculus I', instructor: null, room: 'D-210', courseCode: '201-SN2-RE', section: '00003', days: [1], startMinute: 480, endMinute: 600 };
  const finish = async (how: string) => {
    open();
    await agree();
    await say({ omnivox: 'done', classes: how });
  };

  it('opens the new class times to check', async () => {
    after = { ...mine!, schedule: { term: '20271', missed: 0, classes: [calculus] } };
    await finish('read');
    expect(await screen.findByText('Check your classes')).toBeDefined();
  });

  it('does not ask about classes that are in the schedule already', async () => {
    after = { ...mine!, schedule: { term: '20271', missed: 0, classes: [calculus] } };
    classes = [{ ...calculus, id: 'c', color: 'rose', name: 'My own name for it' }];
    await finish('read');
    expect(await screen.findByText('The list')).toBeDefined();
  });

  it.each([
    ['failed', /class times could not be read. You can upload a screenshot/],
    ['not_out', /class schedule is not in Omnivox yet/],
    ['confirm', /confirm your schedule on its own site first/],
  ])('says so when the class times are missing: %s', async (how, words) => {
    await finish(how);
    expect(await screen.findByText('The list')).toBeDefined();
    expect(screen.getByText(words)).toBeDefined();
  });

  it('also says the next one is not there yet to a student who has classes', async () => {
    classes = [{ ...calculus, id: 'c', color: 'rose' }];
    await finish('not_out');
    expect(await screen.findByText('The list')).toBeDefined();
    expect(screen.getByText(/next schedule is not in Omnivox yet. Your classes stay as they are/)).toBeDefined();
  });
});

it('is one line and one button for an update', async () => {
  mine = { sync: { status: 'ok', lastOkAt: 1, hidden: [] }, items: [], schedule: null };
  open();
  expect(screen.getByRole('heading', { name: 'Update from Omnivox' })).toBeDefined();
  expect(screen.getByText(/never saved/)).toBeDefined();
  expect(screen.queryByRole('listitem')).toBeNull();
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Log in to Omnivox' })));
  expect(frame().src).toBe(`${BOX}/box`);
});

it('can start again after a stop, with a new ticket', async () => {
  open();
  await agree();
  await say({ omnivox: 'stopped' });
  startConnecting.mockResolvedValue({ url: BOX, ticket: 'another' });
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Start again' })));
  expect(startConnecting).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole('button', { name: 'Start again' })).toBeNull();
});

it('says when it cannot open, and does not exist for others', async () => {
  startConnecting.mockRejectedValue(new Error('Could not open the Omnivox login. Try again.'));
  open();
  await agree();
  expect(screen.getByRole('alert').textContent).toMatch(/Could not open/);
  cleanup();
  mine = null;
  open();
  expect(screen.queryByText('Connect Omnivox')).toBeNull();
});

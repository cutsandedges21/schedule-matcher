// Runs public/sw.js itself, with stand-ins for what a browser gives a worker.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { pushPayload } from '../../../../supabase/functions/deliver-notifications/message';

const APP = 'https://www.schedulematcher.app';
const source = readFileSync(new URL('../../../../public/sw.js', import.meta.url), 'utf8');

type Handler = (event: unknown) => void;
let handlers: Record<string, Handler>;
let windows: { postMessage: ReturnType<typeof vi.fn>; focus: ReturnType<typeof vi.fn> }[];
const showNotification = vi.fn(async (_title: string, _options: Record<string, unknown>) => {});
const openWindow = vi.fn(async (_page: string) => {});

beforeEach(() => {
  handlers = {};
  windows = [];
  showNotification.mockClear();
  openWindow.mockClear();
  const self = {
    location: { origin: APP },
    registration: { showNotification },
    clients: { matchAll: async () => windows, openWindow },
    addEventListener: (type: string, handler: Handler) => (handlers[type] = handler),
  };
  vm.runInNewContext(source, { self, URL });
});

async function fire(type: string, event: object) {
  let work: unknown;
  handlers[type]({ ...event, waitUntil: (promise: unknown) => (work = promise) });
  await work;
}
const push = (words: string | null) =>
  fire('push', { data: words === null ? null : { json: () => JSON.parse(words), text: () => words } });
async function tap(open: unknown) {
  const close = vi.fn();
  await fire('notificationclick', { notification: { close, data: { open } } });
  expect(close).toHaveBeenCalled();
}

const notice = { id: 'n1', user_id: 'u1', kind: 'friend_request', title: '@karim wants to be friends', body: 'Karim', link: '/friends' };

describe('a push', () => {
  it('shows what the server sent', async () => {
    await push(pushPayload(notice, APP));
    expect(showNotification).toHaveBeenCalledWith(
      '@karim wants to be friends',
      expect.objectContaining({ body: 'Karim', tag: 'n1', renotify: true, badge: '/badge-96.png', data: { open: `${APP}/friends` } })
    );
  });

  it.each([
    [null, ''],
    ['not json', 'not json'],
    ['{}', ''],
    ['{"notification":{"title":7,"tag":{}}}', ''],
  ])('always shows something for %s', async (words, body) => {
    await push(words);
    // renotify without a tag is an error in every browser.
    expect(showNotification).toHaveBeenCalledWith('Schedule Matcher', expect.objectContaining({ body, tag: '', renotify: false }));
  });
});

describe('a tap', () => {
  it('opens the page when the app is closed', async () => {
    await tap(`${APP}/spaces/1/tasks?task=2`);
    expect(openWindow).toHaveBeenCalledWith('/spaces/1/tasks?task=2');
  });

  it('sends an open app there without loading it again', async () => {
    windows = [{ postMessage: vi.fn(), focus: vi.fn() }];
    await tap(`${APP}/friends`);
    expect(windows[0].postMessage).toHaveBeenCalledWith({ open: '/friends' });
    expect(windows[0].focus).toHaveBeenCalled();
    expect(openWindow).not.toHaveBeenCalled();
  });

  it.each([
    [undefined, '/notifications'],
    ['', '/notifications'],
    ['https://a.example//evil.example', '/notifications'],
    ['https://evil.example/friends', '/friends'],
  ])('stays in the app for %s', async (open, page) => {
    await tap(open);
    expect(openWindow).toHaveBeenCalledWith(page);
  });
});

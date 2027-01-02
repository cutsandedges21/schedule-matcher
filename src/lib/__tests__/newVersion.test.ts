import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { orNewVersion } from '../newVersion';

const gone = new TypeError('Failed to fetch dynamically imported module');
const reload = vi.fn();
const site = vi.fn();
let kept: Map<string, string>;

const index = (script: string) => new Response(`<script type="module" crossorigin src="${script}"></script>`);
/** What became of it: the code, the error, or still waiting for the page to go. */
const outcome = (load: () => Promise<unknown>) =>
  Promise.race([load().then((code) => code, (error: unknown) => error), new Promise((ok) => setTimeout(ok, 20, 'waiting'))]);

beforeEach(() => {
  kept = new Map();
  reload.mockReset();
  site.mockReset().mockImplementation(async () => index('/assets/index-new.js'));
  vi.stubGlobal('document', { querySelector: () => ({ getAttribute: () => '/assets/index-old.js' }) });
  vi.stubGlobal('navigator', { onLine: true });
  vi.stubGlobal('window', { location: { reload } });
  vi.stubGlobal('fetch', site);
  vi.stubGlobal('sessionStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
});
afterEach(() => vi.unstubAllGlobals());

it('hands over the code, and asks the site nothing, when it is there', async () => {
  expect(await outcome(orNewVersion(async () => 'the page'))).toBe('the page');
  expect(site).not.toHaveBeenCalled();
});

it('starts again once when the site has a newer version', async () => {
  const load = orNewVersion(() => Promise.reject(gone));
  expect(await outcome(load)).toBe('waiting');
  expect(reload).toHaveBeenCalledTimes(1);
  expect(await outcome(load)).toBe(gone);
  expect(reload).toHaveBeenCalledTimes(1);
});

it('starts again for the next update, later in the same visit', async () => {
  kept.set('sm:new-version', String(Date.now() - 61_000));
  expect(await outcome(orNewVersion(() => Promise.reject(gone)))).toBe('waiting');
  expect(reload).toHaveBeenCalledTimes(1);
});

it('gives the error after all when the student chose to stay on the page', async () => {
  vi.useFakeTimers();
  try {
    const waiting = orNewVersion(() => Promise.reject(gone))().catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(await Promise.race([waiting, Promise.resolve('waiting')])).toBe(gone);
  } finally {
    vi.useRealTimers();
  }
});

it.each([
  ['the site still has this version', () => site.mockImplementation(async () => index('/assets/index-old.js'))],
  ['there is no connection', () => vi.stubGlobal('navigator', { onLine: false })],
  ['the site does not answer', () => site.mockRejectedValue(new TypeError('Load failed'))],
  ['the site answers with an error', () => site.mockImplementation(async () => new Response('', { status: 500 }))],
  ['the browser keeps nothing', () => vi.stubGlobal('sessionStorage', { getItem: () => { throw new Error('refused'); } })],
])('passes the error on when %s', async (_, given) => {
  given();
  expect(await outcome(orNewVersion(() => Promise.reject(gone)))).toBe(gone);
  expect(reload).not.toHaveBeenCalled();
});

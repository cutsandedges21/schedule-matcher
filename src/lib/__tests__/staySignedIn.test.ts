// @vitest-environment jsdom
// src/lib/__tests__/staySignedIn.test.ts
import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';

const CODE = 'a1'.repeat(32);
let session: object | null;
let installed: boolean;
const invoke = vi.fn();
const verifyOtp = vi.fn();
const rpc = vi.fn();

vi.mock('../supabase', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session } }), verifyOtp: (arg: object) => verifyOtp(arg) },
    rpc: (name: string) => rpc(name),
    functions: { invoke: (name: string, options: object) => invoke(name, options) },
  },
}));
vi.mock('../installPrompt', () => ({ isStandalone: () => installed }));

/** Every opening of the app is a new copy of the module. */
async function openApp(cookie?: string) {
  vi.resetModules();
  if (cookie) document.cookie = `sm_in=${cookie}; Path=/`;
  return import('../staySignedIn');
}

beforeEach(() => {
  session = null;
  installed = true;
  invoke.mockReset().mockResolvedValue({ data: { token_hash: 'hash' }, error: null });
  verifyOtp.mockReset().mockResolvedValue({ error: null });
});
afterEach(() => {
  document.cookie = 'sm_in=; Max-Age=0; Path=/';
  localStorage.clear();
  vi.useRealTimers();
});

it('takes the code out of the address and into a cookie', async () => {
  window.history.replaceState(null, '', `/icon/peek#in=${CODE}`);
  (await openApp()).catchSignInCode();
  expect(window.location.href).toMatch(/\/icon\/peek$/);
  expect(document.cookie).toBe(`sm_in=link.${CODE}`);
});

it('takes a code from no other page, and nothing that is not one', async () => {
  for (const address of [`/friends#in=${CODE}`, '/icon/peek#in=hello', `/icon/nope#in=${CODE}`]) {
    window.history.replaceState(null, '', address);
    (await openApp()).catchSignInCode();
    expect(document.cookie).toBe('');
  }
});

it('signs a new copy in, once', async () => {
  const app = await openApp(`here.${CODE}`);
  await app.arriveSignedIn();
  await app.arriveSignedIn();
  expect(invoke.mock.calls).toEqual([['continue-sign-in', { body: { code: CODE } }]]);
  expect(verifyOtp.mock.calls).toEqual([[{ token_hash: 'hash', type: 'email' }]]);
  expect(document.cookie).toBe('');
  expect(app.asksWho()).toBe(false);
});

it('opens the invite they came from in the new copy, also when the code is refused', async () => {
  for (const refused of [false, true]) {
    sessionStorage.clear();
    if (refused) invoke.mockResolvedValue({ data: null, error: new FunctionsHttpError(new Response('{}', { status: 400 })) });
    await (await openApp(`here.${CODE}/join/aB3_dE5-fG7hJ9kL1mN2pQ`)).arriveSignedIn();
    expect(invoke).toHaveBeenLastCalledWith('continue-sign-in', { body: { code: CODE } });
    expect(sessionStorage.getItem('schedule-matcher:pending-redirect')).toBe('/join/aB3_dE5-fG7hJ9kL1mN2pQ');
    expect(document.cookie).toBe('');
  }
});

it('takes no other page from the cookie', async () => {
  sessionStorage.clear();
  await (await openApp(`here.${CODE}/settings`)).arriveSignedIn();
  expect(sessionStorage.getItem('schedule-matcher:pending-redirect')).toBeNull();
  expect(verifyOtp).toHaveBeenCalled();
});

it('puts the invite in the cookie while the app is being added', async () => {
  session = { user: {} };
  rpc.mockResolvedValue({ data: CODE, error: null });
  sessionStorage.setItem('schedule-matcher:pending-redirect', '/invite/riley');
  const app = await openApp();
  const { renderHook, waitFor } = await import('@testing-library/react');
  renderHook(() => app.useSignInCode(true, true));
  await waitFor(() => expect(document.cookie).toBe(`sm_in=here.${CODE}/invite/riley`));
  sessionStorage.clear();
});

it('asks who it is when the code came in an address', async () => {
  const app = await openApp(`link.${CODE}`);
  await app.arriveSignedIn();
  expect(app.asksWho()).toBe(true);
  app.stopAskingWho();
  expect(app.asksWho()).toBe(false);
});

it('leaves the code alone in the browser, and in an app that is signed in', async () => {
  installed = false;
  await (await openApp(`here.${CODE}`)).arriveSignedIn();
  expect(document.cookie).not.toBe('');
  installed = true;
  session = { user: {} };
  await (await openApp()).arriveSignedIn();
  expect(invoke).not.toHaveBeenCalled();
  expect(document.cookie).toBe('');
});

it('keeps the code while there is no connection, and drops one the server refuses', async () => {
  invoke.mockResolvedValue({ data: null, error: new FunctionsFetchError(new Error('offline')) });
  await (await openApp(`here.${CODE}`)).arriveSignedIn();
  expect(document.cookie).not.toBe('');
  invoke.mockResolvedValue({ data: null, error: new FunctionsHttpError(new Response('{}', { status: 400 })) });
  await (await openApp()).arriveSignedIn();
  expect(document.cookie).toBe('');
  expect(verifyOtp).not.toHaveBeenCalled();
});

it('does not ask who it is when the sign-in is refused', async () => {
  verifyOtp.mockResolvedValue({ error: new Error('expired') });
  const app = await openApp(`link.${CODE}`);
  await app.arriveSignedIn();
  expect(app.asksWho()).toBe(false);
});

it('opens the app anyway when the server never answers', async () => {
  vi.useFakeTimers();
  invoke.mockReturnValue(new Promise(() => {}));
  const app = await openApp(`here.${CODE}`);
  const arrived = vi.fn();
  void app.arriveSignedIn().then(arrived);
  await vi.advanceTimersByTimeAsync(9_000);
  expect(arrived).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(2_000);
  expect(arrived).toHaveBeenCalled();
});

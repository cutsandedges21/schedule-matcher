// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.stubEnv('VITE_VAPID_PUBLIC_KEY', 'BAEC');
const OUR_KEY = [4, 1, 2];
const rpc = vi.fn(async (_name: string, _args: Record<string, string>) => ({ error: null as { message: string } | null }));
vi.mock('../supabase', () => ({ supabase: { rpc } }));
const { disablePush, enablePush, getPushState, pushAsked, refreshPush } = await import('../push');

interface FakeSubscription {
  endpoint: string;
  options: { applicationServerKey: ArrayBuffer };
  toJSON: () => object;
  unsubscribe: () => Promise<boolean>;
}
/** What the browser holds, and how it answers the permission question. */
let held: FakeSubscription | null;
let answer: NotificationPermission;
let made: number;

function subscription(key: number[]): FakeSubscription {
  made += 1;
  return {
    endpoint: `https://web.push.apple.com/${made}`,
    options: { applicationServerKey: new Uint8Array(key).buffer },
    toJSON: () => ({ keys: { p256dh: 'p', auth: 'a' } }),
    unsubscribe: async () => {
      held = null;
      return true;
    },
  };
}
const pushManager = {
  getSubscription: async () => held,
  subscribe: vi.fn(async ({ applicationServerKey }: { applicationServerKey: Uint8Array }) => (held = subscription([...applicationServerKey]))),
};
const saved = () => rpc.mock.calls.filter(([name]) => name === 'save_push_subscription').map(([, args]) => args.p_endpoint);

beforeEach(() => {
  localStorage.clear();
  held = null;
  made = 0;
  answer = 'granted';
  rpc.mockClear();
  rpc.mockResolvedValue({ error: null });
  pushManager.subscribe.mockClear();
  const registration = { pushManager };
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: { getRegistration: async () => registration, register: async () => registration, ready: Promise.resolve(registration) },
  });
  const permission = { permission: 'default' as NotificationPermission, requestPermission: async () => (permission.permission = answer) };
  vi.stubGlobal('Notification', permission);
  vi.stubGlobal('PushManager', class {});
});

describe('turning on', () => {
  it('subscribes with our key, tells the server, and stays on', async () => {
    expect(await getPushState('ana')).toBe('off');
    expect(await enablePush('ana')).toBe('on');
    expect([...new Uint8Array(held!.options.applicationServerKey)]).toEqual(OUR_KEY);
    expect(saved()).toEqual([held!.endpoint]);
    expect(await getPushState('ana')).toBe('on');
  });

  it.each([['denied', 'blocked'], ['default', 'off']] as const)('an answer of %s reads as %s, and Home will not ask', async (given, state) => {
    answer = given;
    expect(await enablePush('ana')).toBe(state);
    expect(held).toBeNull();
    expect(pushAsked('ana')).toBe(true);
  });

  it('is not left half on when the server cannot be told', async () => {
    rpc.mockResolvedValue({ error: { message: 'nope' } });
    await expect(enablePush('ana')).rejects.toThrow('Could not turn on notifications. Try again.');
    expect(held).toBeNull();
    expect(await getPushState('ana')).toBe('off');
  });

  it('puts the browser’s own error in plain words', async () => {
    pushManager.subscribe.mockRejectedValueOnce(new Error('Registration failed - push service error'));
    await expect(enablePush('ana')).rejects.toThrow('Check your connection');
  });
});

describe('on the next open', () => {
  it('replaces a subscription made for an older key', async () => {
    await enablePush('ana');
    held = subscription([9, 9, 9]);
    expect(await getPushState('ana')).toBe('off');
    await refreshPush('ana');
    expect(await getPushState('ana')).toBe('on');
    expect(saved().at(-1)).toBe(held!.endpoint);
  });

  it('replaces one the browser dropped', async () => {
    await enablePush('ana');
    held = null;
    await refreshPush('ana');
    expect(await getPushState('ana')).toBe('on');
  });

  it('stays off after being turned off', async () => {
    await enablePush('ana');
    await disablePush('ana');
    await refreshPush('ana');
    expect(held).toBeNull();
    expect(await getPushState('ana')).toBe('off');
  });
});

describe('a phone that changes hands', () => {
  it('stops at sign-out and comes back for the same student only', async () => {
    await enablePush('ana');
    await disablePush();
    expect(rpc).toHaveBeenLastCalledWith('delete_push_subscription', expect.anything());
    expect(held).toBeNull();

    await refreshPush('bo');
    expect(held).toBeNull();
    await refreshPush('ana');
    expect(held).not.toBeNull();
  });

  it('drops what the last student left behind', async () => {
    await enablePush('ana');
    expect(await getPushState('bo')).toBe('off');
    await refreshPush('bo');
    expect(held).toBeNull();
  });
});

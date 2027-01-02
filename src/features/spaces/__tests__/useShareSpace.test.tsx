// @vitest-environment jsdom
// src/features/spaces/__tests__/useShareSpace.test.tsx
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { SpaceInvite } from '@/domain/spaceMappers';

const DAY = 86_400_000;
const link = (id: string, over: Partial<SpaceInvite> = {}): SpaceInvite => ({
  id, code: `code-${id}`, createdBy: 'me', createdAt: '', expiresAt: new Date(Date.now() + 20 * DAY).toISOString(),
  maxUses: null, useCount: 0, revokedAt: null, ...over,
});

let list: SpaceInvite[];
const create = vi.fn();
const toast = vi.fn();
const shareSheet = vi.fn();
vi.mock('../api', () => ({
  listSpaceInvites: async () => list,
  createSpaceInvite: (...args: unknown[]) => create(...args),
  inviteUrl: (code: string) => `https://app/join/${code}`,
}));
vi.mock('@/components/Toast', () => ({ useToast: () => toast }));

const { useShareSpace, useSpaceLinks } = await import('../useShareSpace');
function Probe() {
  const links = useSpaceLinks('s');
  const { share, uncopied } = useShareSpace({ id: 's', name: 'Calc 2 crew' }, 'me', links);
  return (
    <>
      <button onClick={share}>Share</button>
      <p>{links.data ? 'loaded' : 'loading'}</p>
      {uncopied && <p>{uncopied.code}</p>}
    </>
  );
}
async function open() {
  render(<Probe />);
  await screen.findByText('loaded');
}
const tap = () => fireEvent.click(screen.getByText('Share'));
const sentUrl = () => shareSheet.mock.lastCall?.[0].url;

beforeEach(() => {
  list = [];
  toast.mockReset();
  create.mockReset().mockResolvedValue(link('new'));
  shareSheet.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { share: shareSheet });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('sends the link they already have, in the same tap', async () => {
  list = [link('old')];
  await open();
  tap();
  expect(sentUrl()).toBe('https://app/join/code-old');
  expect(create).not.toHaveBeenCalled();
});

it('makes one the first time, and uses it again after that', async () => {
  await open();
  tap();
  await waitFor(() => expect(sentUrl()).toBe('https://app/join/code-new'));
  expect(create).toHaveBeenCalledWith('s', { expiresInHours: 720, maxUses: null });
  tap();
  expect(shareSheet).toHaveBeenCalledTimes(2);
  expect(create).toHaveBeenCalledTimes(1);
});

it('leaves alone links that are someone else’s, limited, off or nearly over', async () => {
  list = [
    link('a', { createdBy: 'them' }),
    link('b', { maxUses: 5 }),
    link('c', { revokedAt: new Date().toISOString() }),
    link('d', { expiresAt: new Date(Date.now() + DAY).toISOString() }),
  ];
  await open();
  tap();
  await waitFor(() => expect(sentUrl()).toBe('https://app/join/code-new'));
});

it('asks for a second tap when the browser forgot the first', async () => {
  shareSheet.mockRejectedValueOnce(new DOMException('no tap', 'NotAllowedError'));
  await open();
  tap();
  await waitFor(() => expect(toast).toHaveBeenCalledWith('Your link is ready. Tap Share again.'));
  tap();
  expect(sentUrl()).toBe('https://app/join/code-new');
  expect(create).toHaveBeenCalledTimes(1);
});

it('spells the link out when nothing else works', async () => {
  list = [link('old')];
  shareSheet.mockRejectedValue(new DOMException('no', 'NotAllowedError'));
  await open();
  tap();
  expect(await screen.findByText('code-old')).toBeTruthy();
});

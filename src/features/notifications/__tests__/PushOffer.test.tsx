// @vitest-environment jsdom
import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmProvider } from '@/components/ConfirmDialog';
import { ToastProvider } from '@/components/Toast';
import type { PushState } from '@/lib/push';

let state: PushState;
const enablePush = vi.fn(async (_userId: string): Promise<PushState> => 'on');
vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ session: { user: { id: 'u1' } } }) }));
vi.mock('@/lib/push', () => ({
  getPushState: async () => state,
  enablePush,
  pushAsked: (id: string) => localStorage.getItem(id) === '1',
  setPushAsked: (id: string) => localStorage.setItem(id, '1'),
}));
const { default: PushOffer } = await import('../PushOffer');

const PHONE = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131.0 Mobile';
const agent = vi.spyOn(navigator, 'userAgent', 'get');
const show = async (ready = true) => {
  render(
    <StrictMode>
      <ToastProvider>
        <ConfirmProvider>
          <PushOffer ready={ready} />
        </ConfirmProvider>
      </ToastProvider>
    </StrictMode>
  );
  await act(async () => {});
};
const tap = (name: string) => act(async () => void fireEvent.click(screen.getByRole('button', { name })));

beforeEach(() => {
  state = 'off';
  agent.mockReturnValue(PHONE);
  window.matchMedia = vi.fn(() => ({ matches: false })) as unknown as typeof window.matchMedia;
  enablePush.mockClear();
});
afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('PushOffer', () => {
  it('turns notifications on from the tap', async () => {
    await show();
    await tap('Turn on');
    expect(enablePush).toHaveBeenCalledWith('u1');
    expect(screen.getByText('Notifications are on.')).toBeTruthy();
  });

  it('asks once, whatever the answer, and says where to find it later', async () => {
    await show();
    await tap('Not now');
    expect(enablePush).not.toHaveBeenCalled();
    expect(screen.getByText('You can turn them on any time in Settings.')).toBeTruthy();
    cleanup();
    await show();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('says so when turning on fails', async () => {
    enablePush.mockRejectedValueOnce(new Error('This device could not turn on notifications.'));
    await show();
    await tap('Turn on');
    expect(screen.getByText('This device could not turn on notifications.')).toBeTruthy();
  });

  it('keeps quiet with nobody to hear from, on a computer, or when there is nothing to turn on', async () => {
    await show(false);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    cleanup();

    agent.mockReturnValue('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0');
    await show();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    cleanup();

    agent.mockReturnValue(PHONE);
    for (const other of ['on', 'blocked', 'needs-install', 'unsupported', 'unavailable'] as const) {
      state = other;
      await show();
      expect(screen.queryByRole('alertdialog')).toBeNull();
      cleanup();
    }
  });
});

// @vitest-environment jsdom
// src/components/__tests__/SettingsTabs.test.tsx
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

const encode = vi.fn((_text: string, _options: object) => ({ size: 3, data: [[true, true, false], [false, false, true], [true, false, true]] }));
vi.mock('uqr', () => ({ encode: (text: string, options: object) => encode(text, options) }));
vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ profile: { username: 'riley', displayName: 'Riley Chen' } }),
}));
vi.mock('@/features/notifications/NotificationsProvider', () => ({ useNotifications: () => ({ unread: 0 }) }));

const { default: DesktopNav } = await import('../DesktopNav');
const { default: SettingsTabs } = await import('../SettingsTabs');

const LINK = `${window.location.origin}/invite/riley`;

/** jsdom has neither a share sheet nor a clipboard, so each test brings its own. */
function phoneHas(parts: { share?: unknown; clipboard?: unknown }) {
  for (const [key, value] of Object.entries(parts)) {
    Object.defineProperty(navigator, key, { value, configurable: true });
  }
}

afterEach(() => {
  cleanup();
  encode.mockClear();
  for (const key of ['share', 'clipboard']) Reflect.deleteProperty(navigator, key);
});

const button = (name: string) => screen.getByRole('button', { name });
const sheet = () => screen.queryByRole('dialog');
const share = () => act(async () => void fireEvent.click(button('Share link')));

async function openSheet() {
  render(
    <MemoryRouter>
      <SettingsTabs />
    </MemoryRouter>
  );
  expect(sheet()).toBeNull();
  await act(async () => void fireEvent.click(button('My code')));
}

describe('My code', () => {
  it('shows whose code it is, and a code that holds their invite link', async () => {
    await openSheet();
    expect(sheet()!.getAttribute('aria-modal')).toBe('true');
    expect(screen.getByRole('dialog', { name: /Riley Chen.*@riley/ })).toBeDefined();
    await waitFor(() => expect(encode).toHaveBeenCalledWith(LINK, { ecc: 'M', border: 4 }));
    await waitFor(() =>
      expect(screen.getByRole('img', { name: /QR code/ }).querySelector('path')?.getAttribute('d')).toBe(
        'M0 0h2v1h-2zM2 1h1v1h-1zM0 2h1v1h-1zM2 2h1v1h-1z'
      )
    );
  });

  // A camera needs dark on light, so no theme may recolour it.
  it('is black on white whatever the theme', async () => {
    await openSheet();
    const code = screen.getByRole('img', { name: /QR code/ });
    expect(code.style.backgroundColor).toBe('rgb(255, 255, 255)');
    await waitFor(() => expect(code.querySelector('path')?.getAttribute('fill')).toBe('#000000'));
  });

  it('says so when the code cannot be drawn, and still shares the link', async () => {
    encode.mockImplementationOnce(() => {
      throw new Error('no');
    });
    await openSheet();
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('share the link instead'));
    expect(button('Share link')).toBeDefined();
  });

  it('closes on the button, on Escape and on a tap outside, and gives focus back', async () => {
    const ways = [
      () => fireEvent.click(button('Close')),
      () => fireEvent.keyDown(document.activeElement!, { key: 'Escape' }),
      () => fireEvent.click(screen.getByTestId('sheet-backdrop')),
    ];
    for (const close of ways) {
      await openSheet();
      expect(sheet()!.contains(document.activeElement)).toBe(true);
      close();
      expect(sheet()).toBeNull();
      expect(document.activeElement).toBe(button('My code'));
      cleanup();
    }
  });

  it('stays open for a tap inside', async () => {
    await openSheet();
    fireEvent.click(sheet()!);
    expect(sheet()).not.toBeNull();
  });

  it('keeps Tab inside', async () => {
    await openSheet();
    fireEvent.keyDown(document.activeElement!, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(button('Share link'));
    fireEvent.keyDown(document.activeElement!, { key: 'Tab' });
    expect(document.activeElement).toBe(button('Close'));
  });
});

describe('sharing the link from there', () => {
  it('opens the share sheet with the student’s own link', async () => {
    const native = vi.fn().mockResolvedValue(undefined);
    phoneHas({ share: native });
    await openSheet();
    await share();
    expect(native).toHaveBeenCalledWith(expect.objectContaining({ url: LINK }));
    expect(button('Share link')).toBeDefined();
  });

  it('copies it and says so where there is no share sheet', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    phoneHas({ clipboard: { writeText } });
    await openSheet();
    await share();
    expect(writeText).toHaveBeenCalledWith(LINK);
    expect(button('Link copied')).toBeDefined();
    expect(screen.getByRole('status').textContent).toBe('Link copied');
  });

  it('spells the link out when the browser will not copy', async () => {
    phoneHas({ clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } });
    await openSheet();
    await share();
    expect(screen.getByText(LINK)).toBeDefined();
  });
});

describe('the desktop header', () => {
  function tabsAt(path: string) {
    const { container } = render(
      <MemoryRouter initialEntries={[path]}>
        <DesktopNav />
      </MemoryRouter>
    );
    return [...container.querySelectorAll('nav > ul:first-child > li')].map((item) => item.textContent);
  }

  it('has the same four on Settings, and its own tabs elsewhere', () => {
    expect(tabsAt('/settings')).toEqual(['Home', 'My code', 'Instagram', 'Buy me a coffee']);
    cleanup();
    expect(tabsAt('/schedule')).toContain('Calendar');
  });
});

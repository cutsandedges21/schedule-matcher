// @vitest-environment jsdom
// src/features/appIcon/__tests__/IconPicker.test.tsx
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Mark from '@/components/Mark';
import { setAppIcon } from '@/lib/appIcon';
import IconPage from '../IconPage';
import IconPicker from '../IconPicker';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15';

function phone({ installed, userAgent = IPHONE }: { installed: boolean; userAgent?: string }) {
  vi.stubGlobal('matchMedia', () => ({ matches: installed }));
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
}

const openPage = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/icon/:id" element={<IconPage />} />
        <Route path="/" element={<p>Home</p>} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  setAppIcon('slot');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('IconPicker', () => {
  it('changes the logo as soon as one is tapped', () => {
    phone({ installed: true });
    const { container } = render(
      <MemoryRouter>
        <Mark />
        <IconPicker />
      </MemoryRouter>,
    );
    const logo = () => container.querySelector('img')?.getAttribute('src');
    expect(logo()).toBe('/icon.svg');
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'One free slot' }).checked).toBe(true);

    fireEvent.click(screen.getByRole('radio', { name: 'Peek' }));
    expect(logo()).toBe('/icons/peek.svg');
    expect(screen.getByRole('link', { name: /home screen/i }).getAttribute('href')).toBe('/icon/peek');
  });

  it('leaves the home screen out on a computer', () => {
    phone({ installed: false, userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/143.0.0.0 Safari/537.36' });
    render(
      <MemoryRouter>
        <IconPicker />
      </MemoryRouter>,
    );
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(screen.queryByRole('link')).toBeNull();
  });
});

describe('IconPage', () => {
  it('shows the steps in a browser, ending with the old copy', () => {
    phone({ installed: false });
    openPage('/icon/peek');
    expect(screen.getByRole('img', { name: 'The Peek icon' })).toBeDefined();
    expect(screen.getByText('Delete the old one.')).toBeDefined();
    expect(screen.queryByRole('link', { name: 'Open Safari' })).toBeNull();
  });

  it('sends the installed iPhone app to Safari, on the same page', () => {
    phone({ installed: true });
    openPage('/icon/u-free');
    expect(screen.getByRole('link', { name: 'Open Safari' }).getAttribute('href')).toBe(
      `x-safari-${window.location.origin}/icon/u-free`,
    );
    expect(screen.getByRole('button', { name: 'Copy the link' })).toBeDefined();
  });

  it('gives the installed Android app a link to copy instead', () => {
    phone({ installed: true, userAgent: 'Mozilla/5.0 (Linux; Android 16; Pixel 9)' });
    openPage('/icon/peek');
    expect(screen.queryByRole('link', { name: 'Open Safari' })).toBeNull();
    expect(screen.getByText(/in Chrome/).textContent).toContain('/icon/peek in Chrome');
    expect(screen.getByRole('button', { name: 'Copy the link' })).toBeDefined();
  });

  it('goes Home for an icon that does not exist', () => {
    phone({ installed: false });
    openPage('/icon/nope');
    expect(screen.getByText('Home')).toBeDefined();
  });
});

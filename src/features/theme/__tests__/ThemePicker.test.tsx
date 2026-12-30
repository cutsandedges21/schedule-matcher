// @vitest-environment jsdom
// src/features/theme/__tests__/ThemePicker.test.tsx
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { setBackdrop, setTheme } from '@/lib/theme';
import ThemePicker from '../ThemePicker';

const radio = (name: string) => screen.getByRole<HTMLInputElement>('radio', { name });

afterEach(() => {
  cleanup();
  setBackdrop('deep');
  setTheme('dark');
  localStorage.clear();
});

describe('ThemePicker', () => {
  it('starts on Dark and changes the app as soon as one is tapped', () => {
    render(<ThemePicker />);
    expect(radio('Dark').checked).toBe(true);

    fireEvent.click(radio('Light'));
    expect(radio('Light').checked).toBe(true);
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('asks for a background only in Colour', () => {
    render(<ThemePicker />);
    expect(screen.queryByRole('radio', { name: 'Pale' })).toBeNull();

    fireEvent.click(radio('Colour'));
    expect(radio('Deep').checked).toBe(true);
    fireEvent.click(radio('Pale'));
    expect(document.documentElement.dataset.backdrop).toBe('pale');

    fireEvent.click(radio('Dark'));
    expect(screen.queryByRole('radio', { name: 'Pale' })).toBeNull();
  });
});

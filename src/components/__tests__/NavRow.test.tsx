// @vitest-environment jsdom
// src/components/__tests__/NavRow.test.tsx
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import NavRow from '../NavRow';

afterEach(cleanup);

describe('NavRow', () => {
  it('is one link with its label, description and chevron', () => {
    render(
      <MemoryRouter>
        <NavRow to="/privacy" label="Privacy Policy" description="What we keep" />
      </MemoryRouter>
    );

    const link = screen.getByRole('link', { name: /Privacy Policy/ });
    expect(link.getAttribute('href')).toBe('/privacy');
    expect(link.getAttribute('target')).toBeNull();
    expect(screen.getByText('What we keep')).toBeDefined();
    expect(screen.getByText('›')).toBeDefined();
  });
});

// @vitest-environment jsdom
// src/features/legal/__tests__/documents.test.tsx
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentType } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import PrivacyPage from '../PrivacyPage';
import TermsPage from '../TermsPage';

afterEach(cleanup);

function both(Page: ComponentType) {
  const { container } = render(
    <MemoryRouter>
      <Page />
    </MemoryRouter>,
  );
  const read = () => ({
    text: [...container.querySelectorAll('section h2, section p, section li')].map((e) => e.textContent!.replace(/\s+/g, ' ')).join('\n'),
    clauses: [...container.querySelectorAll('section p > span:first-child')].map((n) => n.textContent!),
    /** How many points each list has, and how many paragraphs each section has. */
    shape: [...container.querySelectorAll('section')].map((s) => [s.querySelectorAll('p').length, s.querySelectorAll('li').length]),
    /** The clauses each clause points to. */
    points: [...container.querySelectorAll('section p')].map((p) => (p.textContent!.slice(4).match(/\d+\.\d+/g) ?? []).sort()),
  });
  const en = read();
  fireEvent.click(screen.getByRole('button', { name: 'Français' }));
  return { en, fr: read() };
}

describe.each([
  ['the privacy policy', PrivacyPage],
  ['the terms', TermsPage],
])('%s', (_, Page) => {
  it('has the same clauses in English and in French', () => {
    const { en, fr } = both(Page);
    expect(en.clauses.length).toBeGreaterThan(40);
    expect(fr.clauses).toEqual(en.clauses);
    expect(fr.shape).toEqual(en.shape);
    expect(fr.points).toEqual(en.points);
    expect(new Set(en.clauses).size).toBe(en.clauses.length);
  });

  it('only points to clauses that exist', () => {
    const { en } = both(Page);
    const own = en.text.replace(/clause \d+\.\d+ of the Privacy Policy/g, '');
    for (const [, n] of own.matchAll(/clauses? (\d+\.\d+)/g)) expect(en.clauses).toContain(n);
  });

  it('says Schedule Matcher, never we or us', () => {
    const { en, fr } = both(Page);
    expect(en.text).not.toMatch(/\b(we|us|our|ours)\b/i);
    expect(fr.text).not.toMatch(/\b(nous|notre|nos)\b/i);
  });

  it('has a space on both sides of every link, name and address', () => {
    const { en, fr } = both(Page);
    for (const { text } of [en, fr]) {
      expect(text).not.toMatch(/[a-zà-ÿ](Mossimo|schedulematcher\.info)/);
      expect(text).not.toMatch(/[.;:][A-ZÀ-Ý][a-zà-ÿ]/);
    }
  });
});

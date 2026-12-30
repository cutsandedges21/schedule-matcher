// @vitest-environment jsdom
// src/components/__tests__/Spinner.test.tsx
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Spinner from '../Spinner';

const faded: string[] = [];
beforeEach(() => {
  faded.length = 0;
  // jsdom lays nothing out, and what has no height is not on screen.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 40));
  Element.prototype.animate = vi.fn(function (this: Element) { faded.push(this.textContent ?? ''); return {} as Animation; });
});
afterEach(() => {
  cleanup();
  delete (Element.prototype as Partial<Element>).animate;
  vi.restoreAllMocks();
});

describe('Spinner', () => {
  it('tells a screen reader at once, and everyone else only if it takes a while', () => {
    render(<Spinner label="Loading friends" />);
    const status = screen.getByRole('status', { name: 'Loading friends' });
    expect(status.closest('.animate-late')).toBeTruthy();
  });

  it('brings in what takes its place, and leaves the rest alone', async () => {
    const page = (ready: boolean) => (
      <main>
        <h1>Title</h1>
        {ready ? <p>List</p> : <Spinner inline />}
        <p>Footer</p>
      </main>
    );
    const { rerender } = render(page(false));
    await act(async () => rerender(page(true)));
    expect(faded).toEqual(['List']);
  });

  it('does not bring the next wait in early', async () => {
    const { rerender } = render(<main><Spinner key="code" /></main>);
    await act(async () => rerender(<main><Spinner key="data" /></main>));
    expect(faded).toEqual([]);
  });
});

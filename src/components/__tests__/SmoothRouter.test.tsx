// @vitest-environment jsdom
// src/components/__tests__/SmoothRouter.test.tsx
import { act, cleanup, render, screen } from '@testing-library/react';
import { Route, Routes, useNavigate, type NavigateFunction } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SmoothRouter from '../SmoothRouter';

let go: NavigateFunction;
const risen: string[] = [];

function Page({ title }: { title: string }) {
  go = useNavigate();
  return <main><h1>{title}</h1><p>{title} list</p></main>;
}

function open() {
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'root';
  render(
    <SmoothRouter>
      <Routes>
        <Route path="/" element={<Page key="home" title="Home" />} />
        <Route path="/friends" element={<Page key="friends" title="Friends" />} />
      </Routes>
    </SmoothRouter>,
    { container: root }
  );
}

beforeEach(() => {
  risen.length = 0;
  window.history.replaceState(null, '', '/');
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 40));
  Element.prototype.animate = function (this: Element) {
    if (!this.matches('.screen-leaving')) risen.push(this.textContent ?? '');
    return {} as Animation;
  };
});
afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  delete (Element.prototype as Partial<Element>).animate;
});

describe('going to another screen', () => {
  it('brings in the parts of the new one, top to bottom', async () => {
    open();
    expect(risen).toEqual([]);
    await act(async () => void go('/friends'));
    expect(screen.getByRole('heading').textContent).toBe('Friends');
    expect(risen).toEqual(['Friends', 'Friends list']);
  });

  it('lets the old one fade over it, where nobody can touch or hear it', async () => {
    open();
    await act(async () => void go('/friends'));
    const old = document.querySelector<HTMLElement>('.screen-leaving')!;
    expect(old.textContent).toBe('HomeHome list');
    expect(old.getAttribute('aria-hidden')).toBe('true');
    expect(screen.getAllByRole('heading')).toHaveLength(1);
    // The next tap does not wait for it.
    await act(async () => void go('/'));
    expect(document.querySelectorAll('.screen-leaving')).toHaveLength(1);
    expect(document.querySelector('.screen-leaving')!.textContent).toBe('FriendsFriends list');
  });

  it('ends up on the last of two quick taps', async () => {
    open();
    await act(async () => { void go('/friends'); void go('/'); });
    expect(screen.getByRole('heading').textContent).toBe('Home');
  });

  it('does not move anything for a change of filter, or for going back', async () => {
    open();
    await act(async () => void go('/?with=noah'));
    await act(async () => void go('/friends'));
    document.querySelector('.screen-leaving')?.remove();
    risen.length = 0;
      await act(async () => { window.history.back(); await new Promise((r) => setTimeout(r, 50)); });
    expect(screen.getByRole('heading').textContent).toBe('Home');
    expect(document.querySelector('.screen-leaving')).toBeNull();
    expect(risen).toEqual([]);
  });
});

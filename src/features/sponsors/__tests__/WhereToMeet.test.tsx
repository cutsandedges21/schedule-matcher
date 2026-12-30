// @vitest-environment jsdom
// src/features/sponsors/__tests__/WhereToMeet.test.tsx
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Sponsor } from '@/domain/sponsors';

const listSponsors = vi.fn();
const logSponsorView = vi.fn();
const logSponsorClick = vi.fn();
let school: string | null = null;

vi.mock('../api', () => ({ listSponsors: (campus: string) => listSponsors(campus) }));
vi.mock('@/lib/analytics', () => ({
  logSponsorView: (...args: unknown[]) => logSponsorView(...args),
  logSponsorClick: (...args: unknown[]) => logSponsorClick(...args),
}));
vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ session: { user: { id: 'me' } }, profile: { school } }),
}));

/** jsdom has no layout, so the tests say how much of a card is on screen. */
const watching = new Map<Element, (ratio: number) => void>();
class FakeObserver {
  private targets: Element[] = [];
  constructor(private callback: IntersectionObserverCallback) {}
  observe(target: Element) {
    this.targets.push(target);
    watching.set(target, (ratio) =>
      this.callback([{ intersectionRatio: ratio } as IntersectionObserverEntry], this as unknown as IntersectionObserver),
    );
  }
  disconnect() {
    this.targets.forEach((target) => watching.delete(target));
  }
}

const { default: WhereToMeet } = await import('../WhereToMeet');

/** Each its own kind of business, because one kind gets one card. */
const sponsor = (id: string, over: Partial<Sponsor> = {}): Sponsor => ({
  id,
  name: `Place ${id}`,
  category: `driving school ${id}`,
  logoUrl: `/sponsors/${id}.png`,
  dealText: '10% off with student ID',
  linkUrl: `https://${id}.example`,
  address: `${id} Main Street`,
  priority: false,
  ...over,
});

async function show(list: Sponsor[] | Error, props: { group?: (string | null)[]; show?: boolean } = {}) {
  if (list instanceof Error) listSponsors.mockRejectedValue(list);
  else listSponsors.mockResolvedValue(list);
  const view = render(<WhereToMeet group={props.group ?? []} show={props.show} />);
  await act(async () => {});
  return view;
}

beforeEach(() => {
  school = null;
  vi.stubGlobal('IntersectionObserver', FakeObserver);
});
afterEach(() => {
  cleanup();
  watching.clear();
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('WhereToMeet', () => {
  it('renders nothing at all without sponsors, while loading, and when it fails', async () => {
    expect((await show([])).container.innerHTML).toBe('');
    cleanup();
    expect((await show(new Error('offline'))).container.innerHTML).toBe('');
    cleanup();
    listSponsors.mockReturnValue(new Promise(() => {}));
    expect(render(<WhereToMeet group={[]} />).container.innerHTML).toBe('');
  });

  it('labels every card, and opens the link in a new tab', async () => {
    await show(['a', 'b', 'c', 'd'].map((id) => sponsor(id)));
    const cards = screen.getAllByRole('listitem');
    expect(cards).toHaveLength(3);
    for (const card of cards) {
      const inside = within(card);
      expect(inside.getByText('Sponsored')).toBeDefined();
      expect(inside.getByText(/^driving school [a-d]$/)).toBeDefined();
      expect(inside.getByText('10% off with student ID')).toBeDefined();
      expect(inside.getByText(/Main Street/)).toBeDefined();
      const link = inside.getByRole('link', { name: /Visit site/ });
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toContain('noopener');
      expect(link.getAttribute('href')).toMatch(/^https:\/\/[a-d]\.example$/);
    }
  });

  it('gives two cafés turns on one card: a new draw per page load, the same card while it is open', async () => {
    const cafes = [sponsor('a', { category: 'cafe' }), sponsor('b', { category: 'cafe' })];
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    const view = await show(cafes);
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByText('Place a')).toBeDefined();

    random.mockReturnValue(0.99);
    // Compare hides it on a day with no gap and shows it again on the next.
    view.rerender(<WhereToMeet group={[]} show={false} />);
    view.rerender(<WhereToMeet group={[]} show />);
    expect(screen.getByText('Place a')).toBeDefined();
    cleanup();

    await show(cafes);
    expect(screen.getByText('Place b')).toBeDefined();
    expect(screen.queryByText('Place a')).toBeNull();
  });

  it('counts a view for the café on screen, and none for the one waiting its turn', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    await show([sponsor('a', { category: 'cafe' }), sponsor('b', { category: 'cafe' })]);
    watching.forEach((seen) => seen(1));
    expect(logSponsorView.mock.calls).toEqual([['me', 'b']]);
  });

  it('puts a priority sponsor first', async () => {
    await show([sponsor('a'), sponsor('b'), sponsor('c', { priority: true })]);
    expect(within(screen.getAllByRole('listitem')[0]).getByText('Place c')).toBeDefined();
  });

  it('leaves the deal line out when there is no deal', async () => {
    await show([sponsor('a', { dealText: null })]);
    expect(screen.queryByText(/off/)).toBeNull();
    expect(screen.getByText('a Main Street')).toBeDefined();
  });

  it('shows a letter when the logo will not load', async () => {
    const { container } = await show([sponsor('a', { name: 'corner cafe' })]);
    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('C')).toBeDefined();
  });

  it('asks for the viewer’s campus, then the group’s, then Vanier', async () => {
    school = 'dawson';
    await show([], { group: ['vanier'] });
    expect(listSponsors).toHaveBeenLastCalledWith('dawson');
    cleanup();
    school = null;
    await show([], { group: [null, 'dawson'] });
    expect(listSponsors).toHaveBeenLastCalledWith('dawson');
    cleanup();
    await show([], { group: [null] });
    expect(listSponsors).toHaveBeenLastCalledWith('vanier');
  });

  it('counts a view once half the card is on screen, and only once', async () => {
    await show([sponsor('a'), sponsor('b')]);
    const [first] = screen.getAllByRole('listitem');
    const seen = watching.get(first)!;
    seen(0.2);
    expect(logSponsorView).not.toHaveBeenCalled();
    seen(0.6);
    expect(logSponsorView).toHaveBeenCalledTimes(1);
    expect(logSponsorView.mock.calls[0]).toEqual(['me', expect.stringMatching(/^[ab]$/)]);
    // It stops looking once it has counted. The other card is still waiting.
    expect(watching.size).toBe(1);
  });

  it('counts a click on the button', async () => {
    await show([sponsor('a')]);
    fireEvent.click(screen.getByRole('link', { name: 'Visit site, Place a' }));
    expect(logSponsorClick).toHaveBeenCalledWith('me', 'a');
    expect(logSponsorView).not.toHaveBeenCalled();
  });

  it('hides without loading again, for days with no time in common', async () => {
    const view = await show([sponsor('a')], { show: false });
    expect(view.container.innerHTML).toBe('');
    view.rerender(<WhereToMeet group={[]} show />);
    expect(screen.getByText('Place a')).toBeDefined();
    expect(listSponsors).toHaveBeenCalledTimes(1);
  });
});

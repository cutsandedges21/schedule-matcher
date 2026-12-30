// src/features/theme/__tests__/themes.test.ts
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrastRatio } from '@/domain/hue';
import { BACKDROPS, type ColourPage } from '@/lib/theme';

/**
 * Every look has to stay readable: 4.5:1 for words, 3:1 for the outlines and
 * boxes that say what is picked. This reads the values out of themes.css and
 * applies them in the order the browser does.
 */
const css = readFileSync('src/features/theme/themes.css', 'utf8')
  .replace(/\r\n/g, '\n')
  .replace(/\/\*[\s\S]*?\*\//g, '');

type Values = Record<string, string>;
const RULES = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
  selector: selector.replace(/\s+/g, ' ').trim(),
  values: Object.fromEntries([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value])) as Values,
}));

const PAGES: ColourPage[] = [
  'home', 'schedule', 'compare', 'spaces', 'friends', 'calendar', 'tasks', 'notifications', 'settings',
];

interface Look {
  theme: string;
  backdrop?: string;
  page: ColourPage;
}
const LOOKS: Look[] = [
  { theme: 'dark', page: 'home' },
  { theme: 'light', page: 'home' },
  ...BACKDROPS.flatMap(({ id }) => PAGES.map((page) => ({ theme: 'colour', backdrop: id, page }))),
];

/** What <html> gets: every rule made of nothing but its attributes, the more exact ones last. */
function onPage(look: Look): Values {
  const has = (attribute: string, value: string) =>
    ({ theme: look.theme, backdrop: look.backdrop, page: look.page })[attribute as 'theme'] === value;
  const matched = RULES.flatMap(({ selector, values }) =>
    selector.split(', ').flatMap((one) => {
      if (one === ':root') return [{ weight: 1, values }];
      const parts = [...one.matchAll(/\[data-(\w+)='(\w+)'\]/g)];
      const whole = parts.map(([text]) => text).join('') === one;
      return parts.length > 0 && whole && parts.every(([, a, v]) => has(a, v)) ? [{ weight: parts.length, values }] : [];
    }),
  );
  return Object.assign({}, ...matched.sort((a, b) => a.weight - b.weight).map((m) => m.values));
}

/** Full has black cards on a bright page, so words on a card have values of their own. */
function onCard(look: Look): Values {
  const page = onPage(look);
  if (look.backdrop !== 'full') return page;
  const card = RULES.find((r) => r.selector.includes('.bg-surface, .bg-raised, .bg-high, .bg-free-dim'));
  const step = RULES.find((r) => r.selector === ":where([data-backdrop='full']) .bg-surface");
  if (!card || !step) throw new Error('themes.css no longer has the rules for a card in Full');
  return { ...page, ...card.values, ...step.values };
}

function hex(values: Values, name: string): string {
  const value = values[name];
  const link = value?.match(/^var\(--([\w-]+)\)$/);
  if (link) return hex(values, link[1]);
  if (!/^\d+ \d+ \d+$/.test(value ?? '')) throw new Error(`--${name} is "${value}"`);
  return `#${value.split(' ').map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`;
}

const nameOf = ({ theme, backdrop, page }: Look) => (backdrop ? `${theme}, ${backdrop}, ${page}` : theme);

describe.each(LOOKS.map((look) => [nameOf(look), look] as const))('%s', (_, look) => {
  const page = onPage(look);
  const card = onCard(look);
  const ratio = (v: Values, words: string, behind: string) => contrastRatio(hex(v, words), hex(v, behind));

  it('has readable words on the page', () => {
    for (const words of ['ink', 'body', 'muted', 'faint', 'free-text', 'coral-text', 'butter-text']) {
      expect(ratio(page, words, 'ground'), words).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('has readable words on cards and on what sits on them', () => {
    for (const behind of ['surface', 'raised']) {
      for (const words of ['ink', 'body', 'muted', 'faint', 'free-text', 'coral-text', 'butter-text']) {
        expect(ratio(card, words, behind), `${words} on ${behind}`).toBeGreaterThanOrEqual(4.5);
      }
    }
    for (const words of ['ink', 'body']) expect(ratio(card, words, 'high'), `${words} on high`).toBeGreaterThanOrEqual(4.5);
  });

  it('has readable words on its tints', () => {
    for (const tint of ['free', 'coral', 'butter']) {
      expect(ratio(card, `${tint}-text`, `${tint}-dim`), tint).toBeGreaterThanOrEqual(4.5);
      expect(ratio(card, 'ink', `${tint}-dim`), `ink on ${tint}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('has readable words on the main button, pressed or not', () => {
    for (const v of [page, card]) {
      expect(ratio(v, 'on-accent', 'accent')).toBeGreaterThanOrEqual(4.5);
      expect(ratio(v, 'on-accent', 'accent-press')).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('shows a tick box, and the outline of what has the focus', () => {
    expect(ratio(page, 'box', 'ground')).toBeGreaterThanOrEqual(3);
    expect(ratio(card, 'box', 'surface')).toBeGreaterThanOrEqual(3);
    expect(ratio(page, 'focus', 'ground')).toBeGreaterThanOrEqual(3);
  });
});

/** `lg:bg-surface` is another class than `bg-surface`, so none of the card rules would reach it. */
it('gives a card its background at every screen size', () => {
  const files = (readdirSync('src', { recursive: true }) as string[]).filter((f) => f.endsWith('.tsx') && !f.includes('__tests__'));
  const sized = files.filter((f) => /(?:sm|md|lg|xl|(?:min|max)-\[[^\]]+\]):bg-(?:surface|raised|high|ink|night)\b/.test(readFileSync(`src/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')));
  expect(sized).toEqual([]);
});

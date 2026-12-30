// src/domain/color.ts
import { normalizeClassName } from './text';

export const CLASS_PALETTE = [
  'indigo', 'emerald', 'amber', 'rose', 'sky', 'violet', 'teal', 'orange',
] as const;

export type ClassColor = (typeof CLASS_PALETTE)[number];

export interface ClassColorStyles {
  /** The fill. */
  block: string;
  /** Text on that fill. */
  text: string;
}

/**
 * Solid pastels with near-black text, all well past 7:1. Lime is missing on
 * purpose: it means "free", so no class may ever be that colour. The keys are
 * what the database stores, which is why they still read as Tailwind shades.
 *
 * Full literal Tailwind classes — never build these by interpolation, the
 * JIT scanner cannot see interpolated names and the styles get dropped.
 */
export const CLASS_COLORS: Record<string, ClassColorStyles> = {
  indigo: { block: 'bg-peri', text: 'text-night' },
  emerald: { block: 'bg-mint', text: 'text-night' },
  amber: { block: 'bg-butter', text: 'text-night' },
  rose: { block: 'bg-pink', text: 'text-night' },
  sky: { block: 'bg-azure', text: 'text-night' },
  violet: { block: 'bg-lilac', text: 'text-night' },
  teal: { block: 'bg-aqua', text: 'text-night' },
  orange: { block: 'bg-peach', text: 'text-night' },
};

/**
 * Deterministic name → colour. Because it depends only on the name, the same
 * class gets the same colour for every student, which is what makes shared
 * classes visually obvious in the compare view with no coordination.
 */
export function colorForClass(name: string): ClassColor {
  const normalized = normalizeClassName(name);
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  return CLASS_PALETTE[hash % CLASS_PALETTE.length];
}

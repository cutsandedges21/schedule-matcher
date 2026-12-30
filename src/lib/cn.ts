// src/lib/cn.ts
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * tailwind-merge, told about our own type sizes. Without this it reads
 * `text-title` as a text colour and drops it next to `text-muted`.
 */
export const cn = extendTailwindMerge({
  extend: { classGroups: { 'font-size': [{ text: ['display', 'title', 'heading'] }] } },
});

// src/domain/text.ts

/** Lowercases and collapses punctuation so "BIO-101" and "bio 101" compare equal. */
export function normalizeClassName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** "420-SF3-RE" and "420SF3RE" are one course: Omnivox writes both. */
export const plainCode = (code: string | null) => (code ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
/** "00001" and "1" are one section. */
export const plainSection = (section: string | null) => (section ?? '').trim().toLowerCase().replace(/^0+(?=.)/, '');

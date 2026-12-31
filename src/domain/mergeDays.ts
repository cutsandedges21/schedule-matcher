// src/domain/mergeDays.ts
//
// Apart from ocrSchedule.ts, which brings the whole screenshot reader with it.
import type { ExtractedClass } from './types';

/** Merges identical classes that meet at the same time on several days. */
export function mergeAcrossDays(classes: ExtractedClass[]): ExtractedClass[] {
  const groups = new Map<string, ExtractedClass>();
  for (const c of classes) {
    const key = [
      (c.courseCode ?? c.name).toLowerCase(),
      c.section ?? '',
      c.startMinute,
      c.endMinute,
      c.room ?? '',
    ].join('|');
    const existing = groups.get(key);
    if (existing) existing.days = [...new Set([...existing.days, ...c.days])].sort((a, b) => a - b);
    else groups.set(key, { ...c, days: [...c.days] });
  }
  return [...groups.values()].sort((a, b) => a.days[0] - b.days[0] || a.startMinute - b.startMinute);
}

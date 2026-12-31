// src/features/spaces/spaceColor.ts
import { CLASS_COLORS, colorForClass, type ClassColorStyles } from '@/domain/color';

/** A space's colour, from its id so that renaming it never repaints it. A plan in no space has its own, from its own id. */
export function spaceColor(id: string): ClassColorStyles {
  return CLASS_COLORS[colorForClass(id)] ?? CLASS_COLORS.indigo;
}

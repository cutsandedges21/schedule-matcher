// src/features/spaces/spaceColor.ts
import { CLASS_COLORS, colorForClass, type ClassColorStyles } from '@/domain/color';

/** A space's colour, from its id so that renaming it never repaints it. */
export function spaceColor(spaceId: string): ClassColorStyles {
  return CLASS_COLORS[colorForClass(spaceId)] ?? CLASS_COLORS.indigo;
}

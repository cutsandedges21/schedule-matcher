// src/components/StickyAction.tsx
import type { ReactNode } from 'react';

/**
 * The way forward, always in reach. On a tall phone it sits at the end of the
 * screen, on a short one the rest scrolls away behind it. For a `main` with
 * `px-6` and no padding of its own at the bottom.
 */
export default function StickyAction({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-6 mt-auto bg-gradient-to-t from-ground from-70% to-transparent px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-8">
      {children}
    </div>
  );
}

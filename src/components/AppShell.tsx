// src/components/AppShell.tsx
import type { ReactNode } from 'react';
import BottomNav from './BottomNav';
import DesktopNav from './DesktopNav';
import TopBar from './TopBar';

export default function AppShell({ children }: { children: ReactNode }) {
  return (
    // pb-32 clears the floating bar, so the last thing on a page can always be
    // scrolled out from behind it.
    <div className="min-h-dvh pb-32 lg:pb-12">
      <DesktopNav />
      <TopBar />
      {/* The max-width keeps the full-week grid and card lists at a readable
          line length on a wide monitor instead of stretching edge to edge;
          individual pages keep their own px-4 for the phone layout. */}
      <div className="lg:mx-auto lg:max-w-5xl lg:px-6 lg:py-6">{children}</div>
      <BottomNav />
    </div>
  );
}

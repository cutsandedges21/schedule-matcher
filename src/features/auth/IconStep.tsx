// src/features/auth/IconStep.tsx
import { iconNeedsReload } from '@/lib/appIcon';
import { useHandOver } from '@/lib/useHandOver';
import IconChoices from '@/features/appIcon/IconChoices';
import Button from '@/components/Button';
import { PageHeader } from '@/components/Layout';
import StickyAction from '@/components/StickyAction';

const FADE_MS = 140;

/** Before the app is added, because a phone keeps the icon it was added with. */
export default function IconStep({ onPicked }: { onPicked: () => void }) {
  const page = useHandOver<HTMLElement>();

  async function next() {
    onPicked();
    if (!iconNeedsReload()) return;
    // Faded first, so loading again looks like any other change of screen.
    await page.current
      ?.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, easing: 'ease-out', fill: 'forwards' })
      .finished.catch(() => {});
    window.location.reload();
  }

  return (
    <main
      ref={page}
      className="mx-auto flex min-h-dvh max-w-md flex-col px-6 pt-[max(2.5rem,env(safe-area-inset-top))]"
    >
      <PageHeader title="Pick your app icon" subtitle="Your phone keeps the one you add the app with." />
      <div className="flex flex-1 flex-col justify-center py-8">
        <IconChoices />
      </div>
      <StickyAction>
        <Button onClick={() => void next()} className="w-full">
          Continue
        </Button>
      </StickyAction>
    </main>
  );
}

// src/features/coursework/LaterSection.tsx
import { useId, useState, type ReactNode } from 'react';
import Icon from '@/components/Icon';

/** The last and longest group on the page. It folds like Previous, and starts open. */
export default function LaterSection({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(true);
  const list = useId();
  return (
    <section>
      <h2 className="text-heading font-medium">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? list : undefined}
          onClick={() => setOpen(!open)}
          className="flex min-h-touch w-full items-center justify-between pr-5 text-left"
        >
          Later
          <Icon name="chevron-down" className={`h-5 w-5 shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </h2>
      {open && (
        <div id={list} className="mt-1">
          {children}
        </div>
      )}
    </section>
  );
}

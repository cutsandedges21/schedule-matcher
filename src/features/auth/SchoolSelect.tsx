// src/features/auth/SchoolSelect.tsx
import { useEffect, useRef, useState } from 'react';
import { DEFAULT_SCHOOL_ID, PICKABLE_SCHOOLS, schoolById } from '@/domain/schools';
import Icon from '@/components/Icon';

interface Props {
  selectedId: string;
  onChoose: (id: string) => void;
}

/**
 * A listbox rather than a native `<select>`.
 *
 * A native select cannot show a colour on an option — `<option>` takes text and
 * nothing else on iOS — and the colour is most of what distinguishes one school
 * from the next here. So this keeps the rounded box and the per-row swatches
 * the section had when it was a flat list, and adds the one thing a list was
 * missing: it collapses to a single row, with a chevron saying so.
 *
 * Built to the ARIA listbox pattern, because rolling a menu means taking on
 * what the platform used to do for free: outside taps and Escape both close
 * it, and focus returns to the trigger afterwards so a keyboard user is not
 * dropped at the top of the document.
 */
export default function SchoolSelect({ selectedId, onChoose }: Props) {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const selected = schoolById(selectedId);
  const label = selected.id === DEFAULT_SCHOOL_ID ? 'Choose your school' : selected.name;

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: MouseEvent | TouchEvent) {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    }

    // `pointerdown` rather than `click`: a tap that starts outside and ends on
    // the list would otherwise both close the menu and select a row.
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  function choose(id: string) {
    onChoose(id);
    setOpen(false);
    trigger.current?.focus();
  }

  return (
    <div ref={container} className="relative mt-2">
      <button
        ref={trigger}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`School: ${label}`}
        onClick={() => setOpen((current) => !current)}
        className="flex min-h-[60px] w-full items-center gap-3 rounded-2xl bg-surface px-5 py-3 text-left text-base font-medium active:bg-raised"
      >
        {selected.id !== DEFAULT_SCHOOL_ID && <Dot color={selected.accent} />}
        <span className="flex-1">{label}</span>
        <Icon name="chevron-down" className={`h-5 w-5 shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        // Overlaid rather than pushing the page down, so opening the menu does
        // not shove every section below it out from under the reader's thumb.
        <ul
          role="listbox"
          aria-label="School"
          className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto overscroll-contain rounded-2xl bg-raised p-1.5 shadow-[0_12px_40px_rgba(0,0,0,0.7)]"
        >
          {PICKABLE_SCHOOLS.map((school) => {
            const isSelected = school.id === selectedId;
            return (
              <li key={school.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => choose(school.id)}
                  className="flex min-h-[52px] w-full items-center gap-3 rounded-xl px-4 text-left text-base font-medium active:bg-high"
                >
                  <Dot color={school.accent} />
                  <span className="flex-1">{school.name}</span>
                  {isSelected && <Icon name="check" className="h-5 w-5" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** The college's own colour, ringed so that a dark one still shows on black. */
function Dot({ color }: { color: string }) {
  return <span aria-hidden className="h-5 w-5 shrink-0 rounded-full border-2 border-ink" style={{ backgroundColor: color }} />;
}

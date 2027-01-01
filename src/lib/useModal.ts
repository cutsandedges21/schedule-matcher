// src/lib/useModal.ts
import { useEffect, useRef, type RefObject } from 'react';

const REACHABLE =
  'button:not(:disabled), input:not(:disabled), [href], select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

/**
 * What makes a panel a dialog while it is on screen: it takes the focus and
 * gives it back, Tab goes round inside it, Escape closes it, and the page
 * behind it holds still.
 *
 * Not a native <dialog>. `showModal` is unimplemented in this project's jsdom,
 * so a native dialog could not be tested in the existing Vitest setup — hence
 * these are written out by hand.
 */
export function useModal(panel: RefObject<HTMLElement | null>, onClose: () => void): void {
  /**
   * The escape handler needs the current `onClose`, but must not make it an
   * effect dependency.
   *
   * `onClose` is an inline arrow in the parent, so it has a fresh identity on
   * every render — and the parent re-renders on every keystroke, because edits
   * flow up to the draft and back down. Depending on it tore the effect down
   * and set it up again mid-word, and both halves move focus: the cleanup
   * restores it to the block that opened the sheet, the setup puts it on the
   * panel. Either one blurs the input, and blurring an input is what dismisses
   * the on-screen keyboard — so a student could type exactly one character per
   * tap. Reading it from a ref keeps setup and teardown tied to the sheet
   * opening and closing, which is what they were always meant to track.
   */
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    // Remember what opened the sheet so focus can go back on close, rather
    // than falling to the top of the document.
    const opener = document.activeElement as HTMLElement | null;
    panel.current?.focus();

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab' || !panel.current) return;

      const reachable = panel.current.querySelectorAll<HTMLElement>(REACHABLE);
      if (reachable.length === 0) return;

      const first = reachable[0];
      const last = reachable[reachable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      opener?.focus?.();
    };
    // Mount and unmount only: this is sheet-open/sheet-close setup, not
    // per-render work. See the onCloseRef note above.
  }, []);
}

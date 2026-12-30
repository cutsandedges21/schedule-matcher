// src/components/ConfirmDialog.tsx
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import Button from './Button';
import { inputClassName } from './Field';

export interface ConfirmOptions {
  title: string;
  body?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Paints the confirm button coral. For deleting, removing, leaving. */
  destructive?: boolean;
  /**
   * The student must type this exactly before confirm unlocks — for the
   * irreversible ones (deleting a whole space), where a stray tap on a
   * dialog that looks like every other dialog should not be enough.
   */
  requireText?: string;
}

export interface AskOptions extends ConfirmOptions {
  /** A box to write in, never required. */
  inputLabel: string;
  maxLength?: number;
}

type Confirm = (options: ConfirmOptions) => Promise<boolean>;
/** What they wrote, or null when they backed out. */
type Ask = (options: AskOptions) => Promise<string | null>;

const asText = (options: ConfirmOptions) => (options.body ? `${options.title}\n\n${options.body}` : options.title);

/**
 * Without a provider (a component test rendering one page on its own), fall
 * back to the browser's own dialog rather than throwing — the behaviour under
 * test is what happens after the answer, not the dialog's styling.
 */
const ConfirmContext = createContext<{ confirm: Confirm; ask: Ask }>({
  confirm: (options) => Promise.resolve(window.confirm(asText(options))),
  ask: (options) => Promise.resolve(window.prompt(asText(options))),
});

export function useConfirm(): Confirm {
  return useContext(ConfirmContext).confirm;
}

export function useAsk(): Ask {
  return useContext(ConfirmContext).ask;
}

interface Pending {
  options: ConfirmOptions | AskOptions;
  resolve: (answer: string | null) => void;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);

  const dialogs = useMemo(() => {
    const ask: Ask = (options) => new Promise((resolve) => setPending({ options, resolve }));
    const confirm: Confirm = (options) =>
      new Promise<string | null>((resolve) => setPending({ options, resolve })).then((answer) => answer !== null);
    return { ask, confirm };
  }, []);

  function close(answer: string | null) {
    pending?.resolve(answer);
    setPending(null);
  }

  return (
    <ConfirmContext.Provider value={dialogs}>
      {children}
      {pending && <Dialog options={pending.options} onClose={close} />}
    </ConfirmContext.Provider>
  );
}

function Dialog({
  options,
  onClose,
}: {
  options: ConfirmOptions | AskOptions;
  /** Null for backing out; otherwise what was written, or nothing. */
  onClose: (answer: string | null) => void;
}) {
  const titleId = useId();
  const bodyId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [typed, setTyped] = useState('');
  const [written, setWritten] = useState('');
  const locked = options.requireText !== undefined && typed.trim() !== options.requireText;

  useEffect(() => {
    // Remember what had focus so closing hands it back, and start on Cancel:
    // for a destructive dialog the safe answer should be the one Enter hits.
    const previous = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    return () => previous?.focus?.();
  }, []);

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose(null);
      return;
    }
    if (event.key !== 'Tab') return;
    // Keep Tab inside the dialog: it is modal, so nothing behind it is
    // reachable by pointer either.
    const focusable = panelRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), input, textarea');
    if (!focusable || focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:items-center"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose(null);
      }}
    >
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={options.body ? bodyId : undefined}
        onKeyDown={onKeyDown}
        className="w-full max-w-sm rounded-2xl bg-surface p-6"
      >
        <h2 id={titleId} className="text-heading font-medium">
          {options.title}
        </h2>
        {options.body && (
          <p id={bodyId} className="mt-2 text-base leading-relaxed text-muted">
            {options.body}
          </p>
        )}

        {options.requireText !== undefined && (
          <label className="mt-4 block text-sm text-muted">
            Type <span className="font-semibold text-ink">{options.requireText}</span> to confirm.
            <input
              type="text"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className={`mt-1.5 ${inputClassName}`}
            />
          </label>
        )}

        {'inputLabel' in options && (
          <label className="mt-4 block text-sm text-muted">
            {options.inputLabel}
            <textarea
              rows={3}
              value={written}
              maxLength={options.maxLength}
              onChange={(event) => setWritten(event.target.value)}
              className={`mt-1.5 py-3 ${inputClassName}`}
            />
          </label>
        )}

        <div className="mt-6 flex gap-2">
          <Button ref={cancelRef} variant="secondary" className="flex-1" onClick={() => onClose(null)}>
            {options.cancelLabel ?? 'Cancel'}
          </Button>
          <Button
            variant={options.destructive ? 'danger' : 'primary'}
            className="flex-1"
            disabled={locked}
            onClick={() => onClose(written)}
          >
            {options.confirmLabel ?? 'Confirm'}
          </Button>
        </div>
      </div>
    </div>
  );
}

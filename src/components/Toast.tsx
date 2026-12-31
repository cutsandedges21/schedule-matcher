// src/components/Toast.tsx
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import Icon from './Icon';

type Tone = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  message: string;
  tone: Tone;
  action?: ToastAction;
}

/** One thing to do about it, such as Undo. It closes the toast. */
export interface ToastAction {
  label: string;
  onPress: () => void;
}

type ShowToast = (message: string, tone?: Tone, action?: ToastAction) => void;

/** A no-op outside the provider, so a page rendered alone in a test still works. */
const ToastContext = createContext<ShowToast>(() => {});

export function useToast(): ShowToast {
  return useContext(ToastContext);
}

const TOAST_MS = 3500;
/** Long enough to read it, notice the button and reach it. */
const ACTION_TOAST_MS = 7000;
const MAX_TOASTS = 3;

const TONES: Record<Tone, string> = {
  success: 'bg-ink text-night',
  error: 'bg-coral text-night',
  info: 'bg-raised text-ink',
};

/**
 * Brief confirmation that an action landed — a task created, a vote counted.
 *
 * One polite live region for all of them, present from first render: a
 * region that is inserted together with its message is often not announced at
 * all, because assistive tech only watches regions that already exist.
 *
 * Sits above the bottom tab bar on a phone (bottom-28) and in the corner on a
 * desktop. Errors that need a decision belong inline next to the control, not
 * here — a toast disappears, and the student may not have read it yet.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((t) => t.id !== id));
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);
  }, []);

  const show = useCallback<ShowToast>(
    (message, tone = 'success', action) => {
      const id = nextId.current++;
      setToasts((current) => [...current, { id, message, tone, action }].slice(-MAX_TOASTS));
      timers.current.set(
        id,
        setTimeout(() => dismiss(id), action ? ACTION_TOAST_MS : TOAST_MS)
      );
    },
    [dismiss]
  );

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((timer) => clearTimeout(timer));
  }, []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-28 z-40 flex flex-col items-center gap-2 px-4 lg:bottom-6 lg:items-end lg:px-6"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex max-w-sm items-center gap-2 rounded-full py-1 pl-5 pr-2 text-base font-medium shadow-toast ${TONES[toast.tone]}`}
          >
            <span className="flex-1">{toast.message}</span>
            {toast.action && (
              <button
                type="button"
                onClick={() => {
                  toast.action?.onPress();
                  dismiss(toast.id);
                }}
                className="min-h-touch px-3 font-semibold underline underline-offset-4"
              >
                {toast.action.label}
              </button>
            )}
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label="Dismiss"
              className="flex min-h-touch min-w-touch items-center justify-center text-current opacity-60"
            >
              <Icon name="x" className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

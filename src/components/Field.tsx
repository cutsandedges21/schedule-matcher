// src/components/Field.tsx
import { useId, useLayoutEffect, useRef, type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * The one input look. 16px text comes from index.css (iOS zooms the page on
 * focus below that).
 */
export const inputClassName =
  'min-h-[52px] w-full rounded-xl border-2 border-transparent bg-raised px-4 text-ink outline-none transition-colors focus:border-ink disabled:opacity-50 aria-[invalid=true]:border-coral';

interface FieldChrome {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  /** Hide the label visually but keep it for screen readers. */
  hideLabel?: boolean;
}

function useFieldIds(error?: string | null, hint?: ReactNode) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;
  return { id, hintId, errorId, describedBy };
}

function Chrome({
  id,
  label,
  hint,
  hintId,
  error,
  errorId,
  hideLabel,
  children,
}: FieldChrome & { id: string; hintId?: string; errorId?: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'text-sm text-muted'}>
        {label}
      </label>
      {children}
      {hint && (
        <p id={hintId} className="text-sm text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-sm text-coral">
          {error}
        </p>
      )}
    </div>
  );
}

export function TextField({
  label,
  hint,
  error,
  hideLabel,
  className,
  ...input
}: FieldChrome & ComponentProps<'input'>) {
  const ids = useFieldIds(error, hint);
  return (
    <Chrome {...ids} label={label} hint={hint} error={error} hideLabel={hideLabel}>
      <input
        id={ids.id}
        aria-describedby={ids.describedBy}
        aria-invalid={error ? true : undefined}
        className={cn(inputClassName, className)}
        {...input}
      />
    </Chrome>
  );
}

/** One line of text that shows all of it: a long one wraps, and the field grows. */
export function GrowingField({
  label,
  hint,
  error,
  hideLabel,
  className,
  value,
  onText,
  ...textarea
}: FieldChrome & Omit<ComponentProps<'textarea'>, 'value' | 'onChange'> & { value: string; onText: (text: string) => void }) {
  const ids = useFieldIds(error, hint);
  const field = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const el = field.current;
      if (!el) return;
      el.style.height = 'auto';
      // The border is not in scrollHeight.
      el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [value]);
  return (
    <Chrome {...ids} label={label} hint={hint} error={error} hideLabel={hideLabel}>
      <textarea
        ref={field}
        id={ids.id}
        aria-describedby={ids.describedBy}
        aria-invalid={error ? true : undefined}
        rows={1}
        value={value}
        // Still one line: a pasted line break becomes a space.
        onChange={(e) => onText(e.target.value.replace(/\s*\n\s*/g, ' '))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.preventDefault();
        }}
        className={cn(inputClassName, 'block resize-none overflow-hidden py-3 leading-snug', className)}
        {...textarea}
      />
    </Chrome>
  );
}

export function TextAreaField({
  label,
  hint,
  error,
  hideLabel,
  className,
  ...textarea
}: FieldChrome & ComponentProps<'textarea'>) {
  const ids = useFieldIds(error, hint);
  return (
    <Chrome {...ids} label={label} hint={hint} error={error} hideLabel={hideLabel}>
      <textarea
        id={ids.id}
        aria-describedby={ids.describedBy}
        aria-invalid={error ? true : undefined}
        rows={3}
        className={cn(inputClassName, 'py-3', className)}
        {...textarea}
      />
    </Chrome>
  );
}

export function SelectField({
  label,
  hint,
  error,
  hideLabel,
  className,
  options,
  ...select
}: FieldChrome &
  ComponentProps<'select'> & { options: readonly { value: string; label: string }[] }) {
  const ids = useFieldIds(error, hint);
  return (
    <Chrome {...ids} label={label} hint={hint} error={error} hideLabel={hideLabel}>
      <select
        id={ids.id}
        aria-describedby={ids.describedBy}
        aria-invalid={error ? true : undefined}
        className={cn(inputClassName, 'select-arrow truncate pr-11', className)}
        {...select}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Chrome>
  );
}

export function CheckboxField({
  label,
  description,
  className,
  ...input
}: { label: string; description?: string } & Omit<ComponentProps<'input'>, 'type'>) {
  const id = useId();
  return (
    <label htmlFor={id} className={cn('flex min-h-touch cursor-pointer items-center gap-3 py-2', className)}>
      <input id={id} type="checkbox" {...input} />
      <span className="flex min-w-0 flex-col">
        <span className="text-base text-ink">{label}</span>
        {description && <span className="text-sm text-muted">{description}</span>}
      </span>
    </label>
  );
}

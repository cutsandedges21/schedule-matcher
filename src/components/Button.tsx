import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'md' | 'sm';

/**
 * `bg-ink` (white, in the dark theme) is the one thing to press, so aim for a single `primary`
 * per view. `danger` is for the button that deletes; a quiet "Remove" in a
 * list is a `ghost` with `text-coral`.
 */
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-ink text-night active:bg-ink-press',
  secondary: 'bg-raised text-ink active:bg-high',
  ghost: 'bg-transparent text-muted active:bg-raised',
  danger: 'bg-coral text-night active:opacity-85',
};

/**
 * `sm` never drops below the 44px touch target: two side-by-side actions in a
 * list row (Accept / Decline) have to fit next to a username on a 320px
 * screen, but shrinking the height to buy that space would trade a layout
 * problem for a tap-accuracy one.
 */
const SIZES: Record<Size, string> = {
  md: 'min-h-[52px] px-6 text-base',
  sm: 'min-h-touch px-4 text-sm',
};

/**
 * Shared with any element that needs to look like a Button without being one
 * — e.g. a react-router `<Link>`, which renders an `<a>`. An `<a>` may not
 * contain interactive content, so nesting a real `<button>` inside a `<Link>`
 * is invalid HTML that breaks keyboard/screen-reader semantics; style the
 * link directly with this instead.
 */
export function buttonClassName(
  variant: Variant = 'primary',
  className?: string,
  size: Size = 'md'
): string {
  return cn(
    'inline-flex items-center justify-center rounded-full font-semibold transition-[background-color,opacity,transform] active:scale-[0.98] motion-reduce:transform-none disabled:pointer-events-none disabled:opacity-40',
    SIZES[size],
    VARIANTS[variant],
    className
  );
}

/**
 * `ComponentProps<'button'>` rather than the attribute interface so `ref`
 * passes straight through — React 19 hands refs to function components as an
 * ordinary prop, and ConfirmDialog focuses its Cancel button through one.
 * `type="button"` by default: inside a form, a bare <button> submits it, and
 * every Cancel, Remove and tab chip in this app would otherwise do that.
 */
export default function Button({
  variant = 'primary',
  size = 'md',
  className,
  type = 'button',
  ...props
}: ComponentProps<'button'> & { variant?: Variant; size?: Size }) {
  return <button type={type} {...props} className={buttonClassName(variant, className, size)} />;
}

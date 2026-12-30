// src/components/NavArrow.tsx
import Icon from './Icon';

/** One of a pair of round ‹ › buttons, for stepping through months or weeks. */
export default function NavArrow({
  label,
  icon,
  onClick,
  disabled,
}: {
  label: string;
  icon: 'chevron-left' | 'chevron-right';
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-ink active:bg-raised disabled:opacity-40"
    >
      <Icon name={icon} className="h-5 w-5" />
    </button>
  );
}

// src/components/Chips.tsx

/** One choice out of a few short ones, as pills that wrap. For two or three words, SegmentedControl. */
export default function Chips<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={`min-h-touch max-w-full truncate rounded-full px-4 text-base font-medium transition-colors ${
              active ? 'bg-ink text-night' : 'bg-raised text-ink'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

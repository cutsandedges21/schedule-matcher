// src/features/spaces/SpaceKindPicker.tsx
import { SPACE_KINDS, type SpaceKind } from '@/domain/spaces';

/** Real radio inputs behind the pills, so arrow keys and screen readers treat it as one choice. */
export default function SpaceKindPicker({
  value,
  onChange,
  disabled,
}: {
  value: SpaceKind;
  onChange: (kind: SpaceKind) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset disabled={disabled}>
      <legend className="text-sm text-muted">What is it for?</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {SPACE_KINDS.map((kind) => {
          const checked = kind.id === value;
          return (
            <label
              key={kind.id}
              className={`flex min-h-touch cursor-pointer items-center rounded-full px-4 text-base font-medium transition-colors focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink ${
                checked ? 'bg-ink text-night' : 'bg-raised text-ink'
              }`}
            >
              <input
                type="radio"
                name="space-kind"
                value={kind.id}
                checked={checked}
                onChange={() => onChange(kind.id)}
                className="sr-only"
              />
              {kind.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

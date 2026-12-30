// src/features/school/CollegeButtons.tsx
import { PICKABLE_SCHOOLS } from '@/domain/schools';

/** The colleges to pick from. A second tap on the picked one leaves it picked. */
export default function CollegeButtons({ picked, onPick }: { picked: string | null; onPick: (id: string) => void }) {
  return (
    <div className="mt-3 grid grid-cols-2 gap-2">
      {PICKABLE_SCHOOLS.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={picked === option.id}
          onClick={() => onPick(option.id)}
          className={`flex min-h-[60px] items-center justify-center rounded-full text-lg font-medium transition-colors ${
            picked === option.id ? 'bg-ink text-night' : 'bg-surface text-ink'
          }`}
        >
          {option.name.replace(' College', '')}
        </button>
      ))}
    </div>
  );
}

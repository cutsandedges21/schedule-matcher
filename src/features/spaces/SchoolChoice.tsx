// src/features/spaces/SchoolChoice.tsx
import { PICKABLE_SCHOOLS } from '@/domain/schools';
import Chips from '@/components/Chips';

const BOTH = 'both';
const OPTIONS = [
  ...PICKABLE_SCHOOLS.map((school) => ({ value: school.id, label: school.name.replace(' College', '') })),
  { value: BOTH, label: 'Both' },
];

/**
 * Which college a public space is for, null for both. It is a label people
 * filter by. Nobody is kept out: a Dawson student can join a Vanier space.
 */
export default function SchoolChoice({ value, onChange }: { value: string | null; onChange: (school: string | null) => void }) {
  return (
    <div>
      <p className="mb-2 text-sm text-muted">For students at</p>
      <Chips
        label="For students at"
        options={OPTIONS}
        value={value ?? BOTH}
        onChange={(picked) => onChange(picked === BOTH ? null : picked)}
      />
    </div>
  );
}

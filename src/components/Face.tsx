// src/components/Face.tsx

const EYES = {
  /** Wide open: free. */
  awake: 'h-10 w-3.5',
  /** Half shut: in class. */
  busy: 'h-4 w-3.5',
  /** Shut: late at night. */
  asleep: 'h-1.5 w-6',
} as const;

export type Mood = keyof typeof EYES;

/** Two capsules looking back at you, the same eyes as the Peek icon. Takes the text colour. */
export default function Face({ mood }: { mood: Mood }) {
  return (
    <span aria-hidden className="flex h-10 items-center gap-2.5">
      {[0, 1].map((eye) => (
        <span
          key={eye}
          className={`rounded-full bg-current ${EYES[mood]} ${mood === 'asleep' ? '' : 'motion-safe:animate-blink'}`}
        />
      ))}
    </span>
  );
}

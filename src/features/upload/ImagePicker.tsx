// src/features/upload/ImagePicker.tsx
import { useRef } from 'react';
import { buttonClassName } from '@/components/Button';

/** A little week of class blocks: what a screenshot of a schedule looks like. */
const WEEK = [
  ['h-10 bg-peri', 'h-14 bg-butter'],
  ['h-16 bg-pink'],
  ['h-8 bg-aqua', 'h-12 bg-lilac'],
  ['h-14 bg-peach', 'h-8 bg-pink'],
  ['h-20 bg-mint'],
];

// No camera capture here on purpose: schedules come from Omnivox digitally,
// so there is never a reason to photograph one — only to pick the screenshot
// the student already has.
export default function ImagePicker({ onPick }: { onPick: (file: File) => void }) {
  const libraryRef = useRef<HTMLInputElement>(null);

  function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) onPick(file);
    event.target.value = '';
  }

  return (
    <>
      <input ref={libraryRef} type="file" accept="image/*" onChange={handleChange} className="hidden" />

      {/* The whole card is the button, so there is nothing to aim at. */}
      <button
        type="button"
        onClick={() => libraryRef.current?.click()}
        className="flex flex-col gap-8 rounded-3xl bg-surface p-6 active:bg-raised"
      >
        <span aria-hidden className="flex h-28 gap-2">
          {WEEK.map((day, i) => (
            <span key={i} className={`flex flex-1 flex-col gap-2 ${i % 2 ? 'pt-5' : ''}`}>
              {day.map((block) => (
                <span key={block} className={`block w-full rounded-lg ${block}`} />
              ))}
            </span>
          ))}
        </span>
        <span className={buttonClassName('primary', 'w-full')}>Choose a screenshot</span>
      </button>
    </>
  );
}

// src/features/upload/Screenshot.tsx
import { useEffect, useState } from 'react';
import Button from '@/components/Button';
import { cn } from '@/lib/cn';

/**
 * The student's own screenshot, over the form it belongs to: to check the
 * classes against, or to copy them from when it could not be read. The buttons
 * come first: under a tall picture they are off the screen of a phone. It stays in
 * the browser. Open or closed is where it starts, and the student's from there.
 */
export default function Screenshot({ file, open: startsOpen, onRetry }: { file: File; open: boolean; onRetry: () => void }) {
  const [open, setOpen] = useState(startsOpen);
  const [near, setNear] = useState(false);
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    const made = URL.createObjectURL(file);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [file]);

  return (
    <section className="mb-4" aria-label="Your screenshot">
      <div className="flex gap-2">
        <Button variant="secondary" onClick={() => setOpen(!open)} aria-expanded={open} className="flex-1">
          {open ? 'Hide picture' : 'Show picture'}
        </Button>
        <Button variant="secondary" onClick={onRetry} className="flex-1">
          Try another
        </Button>
      </div>
      {open && url && (
        // Taller than this and the form under it is off the screen of a phone.
        <div className="mt-2 max-h-[45dvh] overflow-auto rounded-2xl bg-surface">
          <button type="button" onClick={() => setNear(!near)} aria-label={near ? 'Make it smaller' : 'Make it bigger'} className={cn('block', near ? 'w-[250%]' : 'w-full')}>
            <img src={url} alt="The screenshot you chose" className="block w-full" />
          </button>
        </div>
      )}
    </section>
  );
}

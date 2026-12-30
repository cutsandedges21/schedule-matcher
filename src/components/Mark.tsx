// src/components/Mark.tsx
import { useAppIcon } from '@/lib/appIcon';
import { cn } from '@/lib/cn';

/** The logo: whichever of the three icons this phone is set to. */
export default function Mark({ className }: { className?: string }) {
  const icon = useAppIcon();
  return (
    <span aria-hidden className={cn('block h-9 w-9 overflow-hidden rounded-[26%]', className)}>
      <img src={icon.svg} alt="" className="h-full w-full" style={{ transform: `scale(${icon.zoom})` }} />
    </span>
  );
}

// src/components/Avatar.tsx
import { useState } from 'react';
import { CLASS_COLORS, colorForClass } from '@/domain/color';
import { photoFailed, usePhoto } from '@/features/profile/photos';

const SIZES = {
  sm: 'h-7 w-7 text-[11px]',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-lg',
  xl: 'h-[4.5rem] w-[4.5rem] text-2xl',
  /** The whole point of the page. Smaller on a short screen, so the button under it stays in sight. */
  hero: 'h-[clamp(5rem,17dvh,11rem)] w-[clamp(5rem,17dvh,11rem)] text-[clamp(1.75rem,6dvh,4rem)]',
} as const;

/**
 * A student's photo if they have added one, otherwise their initials on a
 * colour picked by hashing the username: the same hash that colours classes, so
 * a student's dot is the same colour on every screen and for every viewer. Full
 * literal classes from CLASS_COLORS, never interpolated.
 *
 * Initials show straight away and the photo takes their place once it has
 * arrived, so a slow connection never leaves a hole.
 *
 * Nothing here may be positioned, faded or isolated. AvatarStack overlaps these
 * and draws a ring around each, and a layer of its own would paint one
 * student's photo over the next one's ring.
 */
export default function Avatar({
  username,
  size = 'md',
  preview,
  onCard = false,
}: {
  username: string;
  size?: keyof typeof SIZES;
  /** Shown instead of the stored photo, while a new one is on its way up. */
  preview?: string | null;
  /** On a card in this student's own colour, where initials in that colour would not show. */
  onCard?: boolean;
}) {
  const stored = usePhoto(username);
  const src = preview ?? stored;
  // Whose photo is on screen. A new address for the same person keeps the old
  // picture until the new one arrives; a different person starts from initials.
  const [loaded, setLoaded] = useState<string | null>(null);
  if (!src && loaded !== null) setLoaded(null);

  const showing = src !== null && loaded === username;
  const palette = CLASS_COLORS[colorForClass(username)] ?? CLASS_COLORS.indigo;
  const initials = username.replace(/[^a-z0-9]/gi, '').slice(0, 2).toUpperCase() || '?';

  return (
    <span
      aria-hidden
      // No colour behind a photo: it would show as a thin rim at the edge.
      className={`inline-grid shrink-0 grid-cols-1 grid-rows-1 place-items-center rounded-full font-semibold leading-none ${SIZES[size]} ${showing ? '' : onCard ? 'bg-night text-ink' : `${palette.block} ${palette.text}`}`}
    >
      {!showing && <span className="[grid-area:1/1]">{initials}</span>}
      {src && (
        <img
          key={username}
          src={src}
          alt=""
          loading="lazy"
          draggable={false}
          onLoad={() => setLoaded(username)}
          onError={() => {
            setLoaded(null);
            photoFailed(username, src);
          }}
          className={`h-full w-full rounded-full object-cover [grid-area:1/1] ${showing ? '' : 'invisible'}`}
        />
      )}
    </span>
  );
}

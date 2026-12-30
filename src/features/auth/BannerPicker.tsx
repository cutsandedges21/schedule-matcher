// src/features/auth/BannerPicker.tsx
import { useState, type CSSProperties } from 'react';
import { BANNER_TEXT, bannerById, bannerForHue, bannerGradient, type Banner } from '@/domain/banners';
import { HUE_STEPS } from '@/domain/hue';
import Icon from '@/components/Icon';
import '@/features/friends/card.css';

interface Props {
  selectedId: string | null;
  /** null is "None", stored as null in the column. */
  onChoose: (id: string | null) => void;
}

const WHEEL = HUE_STEPS.map(bannerForHue);

/**
 * No banner, or one of 24 colours. A swatch is painted by the same class as the
 * card, drift included, so it is the real thing at a smaller size.
 */
export default function BannerPicker({ selectedId, onChoose }: Props) {
  // A banner picked before the wheel existed is not on it. It keeps a swatch
  // while the page is open, so trying a colour does not cost you the old one.
  const [earlier] = useState(() => {
    const banner = bannerById(selectedId);
    return banner && !WHEEL.some((b) => b.id === banner.id) ? [banner] : [];
  });

  return (
    <section>
      <h2 className="text-heading font-medium">Banner</h2>
      <fieldset className="mt-3 grid grid-cols-5 gap-2">
        <legend className="sr-only">Banner</legend>
        {[null, ...earlier, ...WHEEL].map((banner) => (
          <Swatch
            key={banner?.id ?? 'none'}
            banner={banner}
            on={(banner?.id ?? null) === selectedId}
            onChoose={onChoose}
          />
        ))}
      </fieldset>
    </section>
  );
}

function Swatch({ banner, on, onChoose }: { banner: Banner | null; on: boolean; onChoose: Props['onChoose'] }) {
  return (
    <label className="relative cursor-pointer">
      <input
        type="radio"
        name="banner"
        checked={on}
        onChange={() => onChoose(banner?.id ?? null)}
        aria-label={banner?.name ?? 'None'}
        className="peer sr-only"
      />
      <span
        className={`flex h-12 items-center justify-center rounded-lg ring-offset-2 ring-offset-ground peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-ink ${
          on ? 'ring-2 ring-ink' : ''
        } ${banner ? 'card-banner' : 'bg-surface text-sm font-medium text-muted'}`}
        style={banner ? ({ '--banner': bannerGradient(banner), color: BANNER_TEXT } as CSSProperties) : undefined}
      >
        {banner ? on && <Icon name="check" className="h-5 w-5" /> : 'None'}
      </span>
    </label>
  );
}

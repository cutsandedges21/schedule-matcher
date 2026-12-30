// src/features/friends/ProfileCard.tsx
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cosmeticById } from '@/domain/cosmetics';
import { bannerById } from '@/domain/banners';
import { effectById } from '@/domain/effects';
import Avatar from '@/components/Avatar';
import CardEffect from './CardEffect';
import SchoolChip from '@/features/theme/SchoolChip';
import type { Profile } from '@/domain/types';

interface Props {
  profile: Profile;
  /** Where tapping the name goes. Omitted in the Settings preview, which is not a link. */
  nameHref?: string;
  /** Trailing control — the Compare link on the Friends list, nothing in the preview. */
  action?: ReactNode;
}

/**
 * A student's card exactly as their friends see it: their colour, their banner,
 * their effect, their school chip.
 *
 * This exists as one component so the Customization preview cannot drift from
 * the real thing on the Friends page. A second copy would look right the day it
 * was written and lie quietly from the next change onwards, which is worse than
 * having no preview — the whole promise of the preview is that it is not an
 * approximation.
 *
 * Cosmetics are applied with inline styles rather than Tailwind classes, the
 * way SchoolChip is: they come from data, and class names must never be built
 * by interpolation because the JIT scanner cannot see them
 * (src/domain/color.ts).
 *
 * With all three slots null this is a plain dark card, which is what a profile
 * that has never opened Customization looks like.
 */
export default function ProfileCard({ profile, nameHref, action }: Props) {
  const cosmetic = cosmeticById(profile.cosmetic);
  const banner = bannerById(profile.banner);
  const effect = effectById(profile.effect);

  const shiny = profile.shinyUsername ? `shiny-username ${cosmetic ? 'on-light' : ''}` : '';

  const names = (
    <>
      <Avatar username={profile.username} />
      <span className="flex min-w-0 flex-col items-start gap-0.5">
        <span className={`max-w-full truncate text-lg font-medium leading-tight ${shiny}`}>
          @{profile.username}
        </span>
        {/* The college sits under the name, not beside it: next to Compare it
            left a twelve letter username with nowhere to go on a phone. */}
        <span className="flex max-w-full items-center gap-2">
          {profile.displayName && (
            // Muted only on a plain card: grey fails AA on every tint we ship.
            // The size carries the hierarchy there instead.
            <span className={`min-w-0 truncate text-sm leading-tight ${cosmetic ? '' : 'text-muted'}`}>{profile.displayName}</span>
          )}
          <SchoolChip school={profile.school} />
        </span>
      </span>
    </>
  );

  // Identical classes on both branches, so the preview and the real card are
  // the same height and the same shape whether or not the name is a link.
  const nameClass = 'flex min-h-touch min-w-0 flex-1 items-center gap-3';
  const nameStyle = cosmetic ? { color: cosmetic.fg } : undefined;

  return (
    <div
      // overflow-hidden is what stops an effect landing on the friend below —
      // rows sit 8px apart, and a card's decoration is deliberately clipped to
      // the card of the student who chose it.
      className="overflow-hidden rounded-xl bg-surface"
      style={cosmetic ? { backgroundColor: cosmetic.background } : undefined}
    >
      <CardEffect banner={banner} effect={effect} />

      <div className="flex min-h-[68px] items-center gap-3 px-4 py-2.5">
        {nameHref ? (
          <Link to={nameHref} className={nameClass} style={nameStyle}>
            {names}
          </Link>
        ) : (
          <div className={nameClass} style={nameStyle}>
            {names}
          </div>
        )}
        {action}
      </div>
    </div>
  );
}

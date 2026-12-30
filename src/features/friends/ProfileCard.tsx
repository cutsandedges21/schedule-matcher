// src/features/friends/ProfileCard.tsx
import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BANNER_GOLD, BANNER_TEXT, bannerById, bannerGradient } from '@/domain/banners';
import Avatar from '@/components/Avatar';
import SchoolChip from '@/features/theme/SchoolChip';
import type { Profile } from '@/domain/types';
import './card.css';

interface Props {
  profile: Profile;
  /** Where tapping the name goes. Omitted in the Settings preview, which is not a link. */
  nameHref?: string;
  /** Trailing control — the Compare link on the Friends list, nothing in the preview. */
  action?: ReactNode;
}

const GOLD_ON_BANNER = {
  '--shine-from': BANNER_GOLD.from,
  '--shine-to': BANNER_GOLD.to,
  '--shine-peak': BANNER_GOLD.peak,
} as CSSProperties;

/**
 * A student's card exactly as their friends see it: their name and their
 * college, on their banner if they picked one.
 *
 * This exists as one component so the Customization preview cannot drift from
 * the real thing on the Friends page. A second copy would look right the day it
 * was written and lie quietly from the next change onwards, which is worse than
 * having no preview — the whole promise of the preview is that it is not an
 * approximation.
 *
 * Every card is the same size. The banner is only ever a background, so nobody
 * can pick their way to more room on a friend's list than anybody else.
 */
export default function ProfileCard({ profile, nameHref, action }: Props) {
  const banner = bannerById(profile.banner);

  const names = (
    <>
      <Avatar username={profile.username} />
      <span className="flex min-w-0 flex-col items-start gap-0.5">
        <span
          className={`max-w-full truncate text-lg font-medium leading-tight ${profile.shinyUsername ? 'shiny-username' : ''}`}
          style={banner ? GOLD_ON_BANNER : undefined}
        >
          @{profile.username}
        </span>
        {/* The college sits under the name, not beside it: next to Compare it
            left a twelve letter username with nowhere to go on a phone. */}
        <span className="flex max-w-full items-center gap-2">
          {profile.displayName && (
            // Muted only on a plain card. A banner has one text colour, and the
            // size carries the hierarchy there instead. Between a college and a
            // button, the smallest phones have room for one letter of it, so
            // there it goes.
            <span
              className={`min-w-0 truncate text-sm leading-tight ${banner ? '' : 'text-muted'} ${
                action ? 'max-[359px]:[&:not(:last-child)]:hidden' : ''
              }`}
            >
              {profile.displayName}
            </span>
          )}
          <SchoolChip school={profile.school} />
        </span>
      </span>
    </>
  );

  // Identical classes on both branches, so the preview and the real card are
  // the same height and the same shape whether or not the name is a link.
  const nameClass = 'flex min-h-touch min-w-0 flex-1 items-center gap-3';

  return (
    <div
      className={`flex min-h-[4.25rem] items-center gap-3 rounded-xl px-4 py-2.5 ${banner ? 'card-banner' : 'bg-surface'}`}
      style={banner ? ({ '--banner': bannerGradient(banner), color: BANNER_TEXT } as CSSProperties) : undefined}
    >
      {nameHref ? (
        <Link to={nameHref} className={nameClass}>
          {names}
        </Link>
      ) : (
        <div className={nameClass}>{names}</div>
      )}
      {action}
    </div>
  );
}

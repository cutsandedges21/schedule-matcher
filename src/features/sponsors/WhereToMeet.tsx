// src/features/sponsors/WhereToMeet.tsx
import { useEffect, useRef, useState } from 'react';
import { logSponsorClick, logSponsorView } from '@/lib/analytics';
import { useAsyncData } from '@/lib/useAsyncData';
import { useAuth } from '@/features/auth/AuthProvider';
import { campusFor, pickSponsors, type Campus, type Sponsor } from '@/domain/sponsors';
import { buttonClassName } from '@/components/Button';
import Icon from '@/components/Icon';
import { Badge, Section } from '@/components/Layout';
import { listSponsors } from './api';

/**
 * Local businesses near campus, for the moment a group has a time and needs a
 * place. They pay for it, so every card says Sponsored.
 *
 * With nothing to show there is nothing at all, no heading and no gap. That is
 * also what happens while it loads and when it fails: this is never worth a
 * spinner or an error on someone else's screen.
 */
export default function WhereToMeet({
  group,
  show = true,
}: {
  /** The schools of everyone meeting. The viewer's own comes first by itself. */
  group: readonly (string | null)[];
  /** False hides it but keeps the cards loaded, for a screen that goes back and forth. */
  show?: boolean;
}) {
  const { session, profile } = useAuth();
  const campus = campusFor([profile?.school, ...group]);
  // Drawn with the load rather than on render, so the cards hold still for as
  // long as the screen is open and somebody else gets a turn on the next one.
  const { data: all, loading } = useAsyncData(() => listSponsors(campus), [campus], undefined, `sponsors:${campus}`);
  const [drawn, setDrawn] = useState<{ campus: Campus; sponsors: Sponsor[] } | null>(() =>
    all ? { campus, sponsors: pickSponsors(all) } : null
  );
  if (all && !loading && drawn?.campus !== campus) setDrawn({ campus, sponsors: pickSponsors(all) });
  const sponsors = drawn?.sponsors ?? [];
  const userId = session?.user.id;

  if (!show || !userId || sponsors.length === 0) return null;

  return (
    <Section title="Where to meet" tour="where-to-meet">
      {/* A swipeable row on a phone, with the next card peeking in. A mouse
          cannot swipe, so on a laptop they stack. */}
      <ul className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-2 overflow-x-auto px-4 [scrollbar-width:none] lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
        {sponsors.map((sponsor) => (
          <SponsorCard key={sponsor.id} sponsor={sponsor} userId={userId} alone={sponsors.length === 1} />
        ))}
      </ul>
    </Section>
  );
}

function SponsorCard({ sponsor, userId, alone }: { sponsor: Sponsor; userId: string; alone: boolean }) {
  const ref = useRef<HTMLLIElement>(null);

  // Seen means at least half of it was on screen, so a card further along the
  // row does not count until somebody swipes to it.
  useEffect(() => {
    if (!ref.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.intersectionRatio < 0.5) return;
        observer.disconnect();
        logSponsorView(userId, sponsor.id);
      },
      { threshold: 0.5 }
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [userId, sponsor.id]);

  return (
    <li
      ref={ref}
      className={`flex shrink-0 snap-start flex-col rounded-2xl bg-surface p-5 lg:w-full ${alone ? 'w-full' : 'w-[86%]'}`}
    >
      <div className="flex items-start gap-3">
        <Logo sponsor={sponsor} />
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 break-words text-lg font-medium leading-tight">{sponsor.name}</p>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <p className="text-sm text-muted first-letter:uppercase">{sponsor.category}</p>
            <Badge>Sponsored</Badge>
          </div>
        </div>
      </div>

      {sponsor.dealText && <p className="mt-4 text-lg font-medium leading-snug">{sponsor.dealText}</p>}
      <p className={`mb-4 text-base text-muted ${sponsor.dealText ? 'mt-1' : 'mt-4'}`}>{sponsor.address}</p>

      <a
        href={sponsor.linkUrl}
        target="_blank"
        rel="noopener noreferrer sponsored"
        aria-label={`Visit site, ${sponsor.name}`}
        onClick={() => logSponsorClick(userId, sponsor.id)}
        className={buttonClassName('secondary', 'mt-auto w-full gap-1.5', 'sm')}
      >
        Visit site
        <Icon name="external" className="h-4 w-4" />
      </a>
    </li>
  );
}

/** On white, because most logos are drawn for it. A letter if the picture will not load. */
function Logo({ sponsor }: { sponsor: Sponsor }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-paper text-xl font-semibold text-night">
      {failed ? (
        <span aria-hidden>{sponsor.name.charAt(0).toUpperCase()}</span>
      ) : (
        <img src={sponsor.logoUrl} alt="" className="h-full w-full object-contain" onError={() => setFailed(true)} />
      )}
    </span>
  );
}

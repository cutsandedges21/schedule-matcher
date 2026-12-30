// src/features/friends/FriendCard.tsx
import { Link } from 'react-router-dom';
import ProfileCard from './ProfileCard';
import { buttonClassName } from '@/components/Button';
import type { Profile } from '@/domain/types';

/**
 * One accepted friend in the Friends list.
 *
 * The card itself is ProfileCard, shared with the preview at the top of
 * Customization so a student sees exactly what their friends do. Tapping the
 * name opens their schedule, which is also where you remove them: next to
 * Compare it was one slip away from the button people actually want.
 */
export default function FriendCard({ friend }: { friend: Profile }) {
  return (
    <li>
      <ProfileCard
        profile={friend}
        nameHref={`/u/${friend.username}`}
        action={
          // The official account has no classes to line up with.
          friend.pinned ? undefined : (
            <Link to={`/compare/${friend.username}`} className={buttonClassName('secondary', 'shrink-0', 'sm')}>
              Compare
            </Link>
          )
        }
      />
    </li>
  );
}

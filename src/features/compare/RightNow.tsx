// src/features/compare/RightNow.tsx
import type { DayStatus } from '@/domain/today';
import { formatMinutesCompact } from '@/domain/time';
import type { Profile } from '@/domain/types';
import Avatar from '@/components/Avatar';
import { rowClassName } from '@/components/Layout';
import { shortName } from './people';

export interface FriendNow {
  friend: Profile;
  /** Null when they have not added a schedule. */
  status: DayStatus | null;
  /** The calendar's name for the break they are in, "Winter break". Null outside one. */
  onBreak: string | null;
}

/**
 * A break goes by its own name: "On break" would read as an hour between two
 * classes. A single day off is just a day without classes.
 */
function wordsFor({ status, onBreak }: FriendNow): string {
  if (!status) return 'No schedule yet';
  if (status.kind === 'busy') return `In class till ${formatMinutesCompact(status.until)}`;
  if (status.next) return `Free till ${formatMinutesCompact(status.next.startMinute)}`;
  if (status.started) return 'Done for today';
  return onBreak ?? 'No classes today';
}

/** What Compare shows before anyone is picked: every friend, and what they are doing this minute. */
export default function RightNow({ friends, onPick }: { friends: FriendNow[]; onPick: (username: string) => void }) {
  return (
    <ul data-tour="right-now" className="flex flex-col gap-2">
      {friends.map((friendNow) => {
        const { friend, status } = friendNow;
        const free = status?.kind === 'free';
        return (
          <li key={friend.id}>
            <button type="button" onClick={() => onPick(friend.username)} className={rowClassName}>
              <Avatar username={friend.username} />
              <span className="min-w-0 flex-1 truncate text-lg font-medium">{shortName(friend)}</span>
              <span className={`max-w-[60%] shrink-0 truncate text-base ${free ? 'text-free' : 'text-muted'}`}>
                {wordsFor(friendNow)}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

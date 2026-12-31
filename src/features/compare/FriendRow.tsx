// src/features/compare/FriendRow.tsx
import { MAX_GROUP_FRIENDS } from '@/domain/constants';
import type { Profile } from '@/domain/types';
import Avatar from '@/components/Avatar';
import Icon from '@/components/Icon';
import { shortName } from './people';

/**
 * Everyone you can compare with, in one swipeable row. Tapping a face adds or
 * removes them. The lime tag is who is free this minute, so the row answers
 * "who's free?" before anything has been tapped.
 */
export default function FriendRow({
  friends,
  selected,
  freeNow,
  onToggle,
}: {
  friends: Profile[];
  selected: string[];
  freeNow: ReadonlySet<string>;
  onToggle: (username: string) => void;
}) {
  const full = selected.length >= MAX_GROUP_FRIENDS;

  return (
    <div data-tour="faces">
      <ul className="flex gap-1 overflow-x-auto px-3 pb-1 pt-1 [scrollbar-width:none]">
        {friends.map((friend) => {
          const on = selected.includes(friend.username);
          const free = freeNow.has(friend.id);
          return (
            <li key={friend.id} className="shrink-0">
              <button
                type="button"
                aria-pressed={on}
                aria-label={`${shortName(friend)}${free ? ', free now' : ''}`}
                // A full group must still let you take someone out.
                disabled={full && !on}
                onClick={() => onToggle(friend.username)}
                className="flex w-[76px] flex-col items-center rounded-2xl py-2 disabled:opacity-40"
              >
                <span className={`relative rounded-full p-1 ring-[3px] ${on ? 'ring-ink' : 'ring-transparent'}`}>
                  <Avatar username={friend.username} size="lg" />
                  {on && (
                    <span className="absolute -right-0.5 -top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-ink text-night">
                      <Icon name="check" className="h-3 w-3" />
                    </span>
                  )}
                  {free && (
                    <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full bg-free px-2 pb-1 pt-0.5 text-[11px] font-semibold leading-none text-night ring-2 ring-ground">
                      free
                    </span>
                  )}
                </span>
                <span className={`mt-2.5 w-full truncate text-center text-sm ${on ? 'text-ink' : 'text-muted'}`}>
                  {shortName(friend)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {full && <p className="px-4 pt-1 text-sm text-muted">Five friends is the most at once.</p>}
    </div>
  );
}

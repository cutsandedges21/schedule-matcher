// src/features/friends/FriendSearch.tsx
import { useState } from 'react';
import { sendFriendRequest } from './useFriends';
import { useProfileSearch } from './useProfileSearch';
import Avatar from '@/components/Avatar';
import Button from '@/components/Button';
import { TextField } from '@/components/Field';
import TwoLines from '@/components/TwoLines';
import type { Profile } from '@/domain/types';

interface Props {
  userId: string;
  onSent: () => void;
}

export default function FriendSearch({ userId, onSent }: Props) {
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  /** Asked since the last keystroke, so not offered in this list. */
  const [asked, setAsked] = useState<ReadonlySet<string>>(new Set());
  const { people, error } = useProfileSearch(query, userId);
  const results = people.filter((person) => !asked.has(person.id));
  const note = message ?? error;

  function handleChange(value: string) {
    setQuery(value);
    setMessage(null);
    setAsked(new Set());
  }

  async function handleSend(target: Profile) {
    try {
      await sendFriendRequest(userId, target.id);
      setMessage(`Request sent to @${target.username}.`);
      setAsked((current) => new Set(current).add(target.id));
      onSent();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not send that request.');
    }
  }

  return (
    <section>
      <TextField
        label="Find by name or username"
        hideLabel
        value={query}
        onChange={(e) => handleChange(e.target.value)}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        placeholder="Name or username"
        className="rounded-full px-6 text-center placeholder:text-center focus:text-left"
      />

      {note && <p className="mt-2 px-2 text-base text-muted">{note}</p>}

      {results.length > 0 && (
        <ul className="mt-2 flex flex-col gap-2">
          {results.map((profile) => (
            <li key={profile.id} className="flex min-h-[64px] items-center gap-3 rounded-xl bg-surface px-4 py-2.5">
              <Avatar username={profile.username} />
              <TwoLines title={`@${profile.username}`} detail={profile.displayName ?? ''} />
              <Button size="sm" onClick={() => void handleSend(profile)}>Add</Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

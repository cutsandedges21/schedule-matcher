// src/features/friends/FriendSearch.tsx
import { useEffect, useRef, useState } from 'react';
import { searchProfiles, sendFriendRequest } from './useFriends';
import Avatar from '@/components/Avatar';
import Button from '@/components/Button';
import { TextField } from '@/components/Field';
import TwoLines from '@/components/TwoLines';
import type { Profile } from '@/domain/types';

interface Props {
  userId: string;
  onSent: () => void;
}

const DEBOUNCE_MS = 300;

export default function FriendSearch({ userId, onSent }: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Profile[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const sequence = useRef(0);

  useEffect(() => {
    const mySequence = ++sequence.current;
    const timer = setTimeout(() => {
      searchProfiles(query, userId)
        .then((found) => {
          // Stale-response guard: on cellular, requests for "ale" and
          // "alexis" routinely return out of order. Only apply the response
          // that matches the most recently fired search — otherwise the
          // list can show results for an earlier query while the field
          // reads something else, and the student adds the wrong person.
          if (sequence.current === mySequence) setResults(found);
        })
        .catch((error: unknown) => {
          if (sequence.current !== mySequence) return;
          setMessage(error instanceof Error ? error.message : 'Could not search right now.');
          setResults([]);
        });
    }, DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [query, userId]);

  function handleChange(value: string) {
    setQuery(value);
    setMessage(null);
  }

  async function handleSend(target: Profile) {
    try {
      await sendFriendRequest(userId, target.id);
      setMessage(`Request sent to @${target.username}.`);
      setResults(results.filter((r) => r.id !== target.id));
      onSent();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not send that request.');
    }
  }

  return (
    <section>
      <TextField
        label="Find by username"
        hideLabel
        value={query}
        onChange={(e) => handleChange(e.target.value)}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        placeholder="Or find someone by username"
        className="rounded-full px-6 text-center placeholder:text-center focus:text-left"
      />

      {message && <p className="mt-2 px-2 text-base text-muted">{message}</p>}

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

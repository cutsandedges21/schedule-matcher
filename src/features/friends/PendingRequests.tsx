// src/features/friends/PendingRequests.tsx
import { useState } from 'react';
import { acceptFriendRequest, removeFriendship, type FriendRequest } from './useFriends';
import Avatar from '@/components/Avatar';
import Button from '@/components/Button';
import Icon from '@/components/Icon';
import { Notice } from '@/components/Layout';

interface Props {
  requests: FriendRequest[];
  onChanged: () => void;
}

export default function PendingRequests({ requests, onChanged }: Props) {
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (requests.length === 0) return null;

  async function handleAccept(id: string) {
    setError(null);
    setPendingId(id);
    try {
      await acceptFriendRequest(id);
      onChanged();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not accept that request.');
    } finally {
      setPendingId(null);
    }
  }

  async function handleRemove(id: string) {
    setError(null);
    setPendingId(id);
    try {
      await removeFriendship(id);
      onChanged();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update that request.');
    } finally {
      setPendingId(null);
    }
  }

  return (
    <section aria-label="Friend requests" className="flex flex-col gap-2">
      {error && <Notice tone="error">{error}</Notice>}

      <ul className="flex flex-col gap-2">
        {requests.map((request) => {
          const busy = pendingId === request.id;
          const incoming = request.direction === 'incoming';
          return (
            // White for the ones waiting on you; the ones you sent stay quiet.
            <li
              key={request.id}
              className={`flex items-center gap-3 rounded-2xl p-3 pl-4 ${incoming ? 'bg-ink text-night' : 'bg-surface'}`}
            >
              <Avatar username={request.profile.username} />
              {/* min-w-0 so a long username truncates instead of shoving the
                  buttons off the right edge of a narrow phone. */}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base font-medium">@{request.profile.username}</span>
                <span className={`block truncate text-sm ${incoming ? '' : 'text-muted'}`}>
                  {incoming ? 'Wants to be friends' : 'Request sent'}
                </span>
              </span>
              {incoming && (
                <Button size="sm" className="bg-night text-ink active:bg-raised" disabled={busy} onClick={() => void handleAccept(request.id)}>
                  {busy ? '…' : 'Accept'}
                </Button>
              )}
              <button
                type="button"
                aria-label={incoming ? `Decline @${request.profile.username}` : `Cancel your request to @${request.profile.username}`}
                disabled={busy}
                onClick={() => void handleRemove(request.id)}
                className="-ml-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full disabled:opacity-40"
              >
                <Icon name="x" className="h-5 w-5" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

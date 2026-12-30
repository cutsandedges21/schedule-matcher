// src/features/friends/FriendsPage.tsx
import { useState } from 'react';
import { useAuth } from '@/features/auth/AuthProvider';
import { useFriends } from './useFriends';
import FriendSearch from './FriendSearch';
import PendingRequests from './PendingRequests';
import FriendCard from './FriendCard';
import Button from '@/components/Button';
import Spinner from '@/components/Spinner';
import { InlineEmpty, Notice, PageHeader } from '@/components/Layout';
import { copyToClipboard } from '@/lib/clipboard';

export default function FriendsPage() {
  const { session, profile } = useAuth();
  const { friends, requests, loading, error, reload } = useFriends(session?.user.id);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  if (loading) return <Spinner label="Loading friends" />;

  // The one official account (migration 0015) always sorts last, regardless
  // of when the friendship was created. `sort` is stable in every evergreen
  // engine, so everyone else keeps whatever order the query returned them in.
  const sortedFriends = [...friends].sort((a, b) => Number(a.pinned) - Number(b.pinned));

  const inviteUrl = `${window.location.origin}/invite/${profile?.username}`;

  async function shareInvite() {
    setCopyFailed(false);
    const text = 'Add me on Schedule Matcher so we can see when we’re both free.';

    // The native share sheet is the better invite path on a phone — texting
    // or AirDropping the link beats copying it and switching apps to paste
    // it. Falls back to the clipboard on desktop and browsers without support.
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Schedule Matcher', text, url: inviteUrl });
      } catch {
        // The student closed the share sheet — not a failure.
      }
      return;
    }

    try {
      await copyToClipboard(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyFailed(true);
    }
  }

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 pt-2">
      <PageHeader title="Friends" />

      {error && <Notice tone="error">{error}</Notice>}

      <PendingRequests requests={requests} onChanged={reload} />

      <div className="flex flex-col gap-2">
        <Button onClick={() => void shareInvite()} className="w-full">
          {copied ? 'Link copied' : 'Send your invite link'}
        </Button>
        {copyFailed && (
          <Notice tone="warning">
            Could not share it. Your link: <span className="select-all break-all font-medium">{inviteUrl}</span>
          </Notice>
        )}
        <FriendSearch userId={session!.user.id} onSent={reload} />
      </div>

      {sortedFriends.length === 0 ? (
        <InlineEmpty>Nobody yet. Send your link to the group chat.</InlineEmpty>
      ) : (
        <ul className="flex flex-col gap-2">
          {sortedFriends.map((friend) => (
            <FriendCard key={friend.id} friend={friend} />
          ))}
        </ul>
      )}
    </main>
  );
}

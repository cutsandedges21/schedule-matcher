// src/features/friends/FriendsPage.tsx
import { useAuth } from '@/features/auth/AuthProvider';
import { useNotifications } from '@/features/notifications/NotificationsProvider';
import { useFriends } from './useFriends';
import FriendSearch from './FriendSearch';
import PendingRequests from './PendingRequests';
import FriendCard from './FriendCard';
import Spinner from '@/components/Spinner';
import { InlineEmpty, Notice, PageHeader } from '@/components/Layout';
import InviteLinkButton from './InviteLinkButton';

export default function FriendsPage() {
  const { session, profile } = useAuth();
  const { refresh: refreshBadge } = useNotifications();
  const { friends, requests, loading, error, reload } = useFriends(session?.user.id);

  if (loading) return <Spinner label="Loading friends" />;

  // The one official account (migration 0015) always sorts last, regardless
  // of when the friendship was created. `sort` is stable in every evergreen
  // engine, so everyone else keeps whatever order the query returned them in.
  const sortedFriends = [...friends].sort((a, b) => Number(a.pinned) - Number(b.pinned));

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 pt-2">
      <PageHeader title="Friends" />

      {error && <Notice tone="error">{error}</Notice>}

      <PendingRequests
        requests={requests}
        onChanged={() => {
          void reload();
          // Answering a request also reads the notice about it.
          void refreshBadge();
        }}
      />

      <div data-tour="add-friends" className="flex flex-col gap-2">
        <InviteLinkButton username={profile?.username ?? ''}>Send your invite link</InviteLinkButton>
        <FriendSearch userId={session!.user.id} onSent={reload} />
      </div>

      {sortedFriends.length === 0 ? (
        <InlineEmpty>Nobody yet. Send your link to the group chat.</InlineEmpty>
      ) : (
        <ul data-tour="friends" className="flex flex-col gap-2">
          {sortedFriends.map((friend) => (
            <FriendCard key={friend.id} friend={friend} />
          ))}
        </ul>
      )}
    </main>
  );
}

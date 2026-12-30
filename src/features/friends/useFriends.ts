// src/features/friends/useFriends.ts
import { supabase } from '@/lib/supabase';
import { PROFILE_COLUMNS, rowToProfile, type ProfileRow } from '@/domain/mappers';
import { parseProfileSearch } from '@/domain/profileSearch';
import type { Profile } from '@/domain/types';
import { useAsyncData } from '@/lib/useAsyncData';

export interface FriendRequest {
  id: string;
  profile: Profile;
  direction: 'incoming' | 'outgoing';
}

interface FriendshipRow {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: 'pending' | 'accepted';
  requester: ProfileRow;
  addressee: ProfileRow;
}

const SELECT = `
  id, requester_id, addressee_id, status,
  requester:profiles!friendships_requester_id_fkey(${PROFILE_COLUMNS}),
  addressee:profiles!friendships_addressee_id_fkey(${PROFILE_COLUMNS})
`;

export interface Friends {
  friends: Profile[];
  requests: FriendRequest[];
}

const NOBODY: Friends = { friends: [], requests: [] };
const COULD_NOT_LOAD = 'Could not load your friends. Check your connection and try again.';

export async function loadFriends(userId: string): Promise<Friends> {
  const { data, error } = await supabase.from('friendships').select(SELECT);

  // A failed query is indistinguishable from "no friendships exist" unless
  // we check the error explicitly — otherwise a real outage renders a
  // serene, and false, "No friends yet".
  if (error) throw new Error(COULD_NOT_LOAD);

  const rows = (data ?? []) as unknown as FriendshipRow[];
  const other = (r: FriendshipRow) => rowToProfile(r.requester_id === userId ? r.addressee : r.requester);
  return {
    friends: rows.filter((r) => r.status === 'accepted').map(other),
    requests: rows
      .filter((r) => r.status === 'pending')
      .map((r) => ({
        id: r.id,
        profile: other(r),
        direction: r.requester_id === userId ? ('outgoing' as const) : ('incoming' as const),
      })),
  };
}

export function useFriends(userId: string | undefined) {
  const { data, loading, error, reload } = useAsyncData(
    () => (userId ? loadFriends(userId) : new Promise<never>(() => {})),
    [userId],
    COULD_NOT_LOAD,
    'friends:mine'
  );
  return { ...(data ?? NOBODY), loading, error, reload };
}

/**
 * `classes` is friends-only under RLS while `profiles` is world-readable, so
 * a profile can load successfully for a total stranger while their classes
 * query silently returns []. Checking `friendships` (readable for the
 * viewer's own rows) lets callers tell "not friends" apart from "friend has
 * no schedule yet" instead of asserting the latter about someone they can't
 * actually see.
 */
export async function areFriends(viewerId: string, targetId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('friendships')
    .select('id')
    .eq('status', 'accepted')
    .or(
      `and(requester_id.eq.${viewerId},addressee_id.eq.${targetId}),and(requester_id.eq.${targetId},addressee_id.eq.${viewerId})`
    )
    .maybeSingle();

  if (error) throw new Error('Could not check friendship status.');
  return data !== null;
}

export async function sendFriendRequest(requesterId: string, addresseeId: string) {
  const { error } = await supabase.from('friendships').insert({
    requester_id: requesterId,
    addressee_id: addresseeId,
    status: 'pending',
  });
  if (error) {
    throw new Error(
      error.code === '23505'
        ? "You're already connected or a request is pending."
        : 'Could not send that request.'
    );
  }
}

export async function acceptFriendRequest(friendshipId: string) {
  const { error } = await supabase
    .from('friendships')
    .update({ status: 'accepted', responded_at: new Date().toISOString() })
    .eq('id', friendshipId);
  if (error) throw new Error('Could not accept that request.');
}

/** Declining and unfriending are the same operation: delete the row. */
export async function removeFriendship(friendshipId: string) {
  const { error } = await supabase.from('friendships').delete().eq('id', friendshipId);
  if (error) throw new Error('Could not update that request.');
}

/**
 * Same delete as removeFriendship, keyed by the other person's id instead of
 * the friendship row's own id. FriendCard only has the friend's Profile —
 * unlike PendingRequests, which already carries the friendship id — so this
 * looks the row up by the pair, the same `.or()` shape areFriends uses.
 */
export async function removeFriend(myUserId: string, otherUserId: string) {
  const { error } = await supabase
    .from('friendships')
    .delete()
    .or(
      `and(requester_id.eq.${myUserId},addressee_id.eq.${otherUserId}),and(requester_id.eq.${otherUserId},addressee_id.eq.${myUserId})`
    );
  if (error) throw new Error('Could not remove that friend.');
}

/**
 * People whose username or name starts with what was typed, username matches
 * first. Two queries rather than one `or`, so a common first name cannot push
 * the exact username out of the limit.
 */
export async function searchProfiles(query: string, excludeId: string): Promise<Profile[]> {
  const { usernamePattern, namePattern } = parseProfileSearch(query);
  const profiles = () => supabase.from('profiles').select(PROFILE_COLUMNS);

  const answers = await Promise.all([
    usernamePattern && profiles().ilike('username', usernamePattern).neq('id', excludeId).order('username').limit(10),
    namePattern && profiles().regexIMatch('display_name', namePattern).neq('id', excludeId).order('display_name').limit(10),
  ]);

  const found = new Map<string, Profile>();
  for (const answer of answers) {
    if (!answer) continue;
    if (answer.error) throw new Error('Could not search right now.');
    for (const row of (answer.data ?? []) as ProfileRow[]) {
      if (!found.has(row.id)) found.set(row.id, rowToProfile(row));
    }
  }
  return [...found.values()];
}

export async function findProfileByUsername(username: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .eq('username', username)
    .maybeSingle();

  if (error) throw new Error('Could not check that invite link.');
  return data ? rowToProfile(data as ProfileRow) : null;
}

/**
 * Opening an invite link is instant, mutual consent — unlike sendFriendRequest,
 * this skips the pending/accept step entirely. See migration 0014: the
 * `accept_invite` RPC runs security definer so it can write an already-
 * accepted row that a direct insert would be rejected for.
 */
export async function acceptInvite(username: string): Promise<void> {
  const { error } = await supabase.rpc('accept_invite', { p_username: username });
  if (error) throw new Error(error.message || 'Could not use that invite link.');
}

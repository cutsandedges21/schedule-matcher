// src/features/friends/invite.ts
import { shareOrCopy } from '@/lib/clipboard';

/** Whoever opens it signs in, or up, and becomes this student's friend. */
export function inviteLink(username: string): string {
  return `${window.location.origin}/invite/${username}`;
}

/**
 * Sends a student's own link: the phone's share sheet, or a copy where there is
 * none. Throws when the browser will not copy either, so the caller can say so.
 */
export function shareInvite(username: string) {
  return shareOrCopy({
    title: 'Schedule Matcher',
    text: 'Add me on Schedule Matcher so we can see when we’re both free.',
    url: inviteLink(username),
  });
}

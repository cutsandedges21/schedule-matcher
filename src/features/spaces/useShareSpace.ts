// src/features/spaces/useShareSpace.ts
import { useState } from 'react';
import { SHARE_LINK_HOURS, linkToShare } from '@/domain/spaces';
import type { Space, SpaceInvite } from '@/domain/spaceMappers';
import { useToast } from '@/components/Toast';
import { shareOrCopy } from '@/lib/clipboard';
import { nowMs } from '@/lib/pretend';
import { messageOf } from '@/lib/supabaseErrors';
import { useAsyncData, type AsyncData } from '@/lib/useAsyncData';
import { useBusyAction } from '@/lib/useBusyAction';
import { createSpaceInvite, inviteUrl, listSpaceInvites } from './api';

/** The links this student may see: all of them for an admin, their own for everyone else. */
export function useSpaceLinks(spaceId: string): AsyncData<SpaceInvite[]> {
  return useAsyncData(() => listSpaceInvites(spaceId), [spaceId], 'Could not load invite links.', `spaces:links:${spaceId}`);
}

/**
 * One tap from a space to the phone's share sheet. Each student has a link of
 * their own, made the first time they share and sent again after that.
 */
export function useShareSpace(space: Pick<Space, 'id' | 'name'>, viewerId: string, links: AsyncData<SpaceInvite[]>) {
  const toast = useToast();
  const { busy, run } = useBusyAction();
  /** The link to spell out, once the browser has refused to share or copy it. */
  const [uncopied, setUncopied] = useState<SpaceInvite | null>(null);

  async function send(invite: SpaceInvite, justMade = false) {
    setUncopied(null);
    try {
      const result = await shareOrCopy({
        title: space.name,
        text: `Join “${space.name}” on Schedule Matcher.`,
        url: inviteUrl(invite.code),
      });
      if (result === 'copied') toast('Link copied.');
    } catch {
      // Safari can forget the tap while the link is being made. The next one has nothing to wait for.
      if (justMade) {
        toast('Your link is ready. Tap Share again.');
        return;
      }
      setUncopied(invite);
      toast('Could not share it. Press and hold the link instead.', 'error');
    }
  }

  // Only making a link counts as busy: some phones never say that the share
  // sheet was closed, and the button must not wait for it.
  function share() {
    const mine = linkToShare(links.data ?? [], viewerId, nowMs());
    if (mine) return void send(mine);
    void run(async () => {
      let made: SpaceInvite;
      try {
        // Tapped before the list arrived: ask, rather than make a second link.
        const known = links.data ? undefined : linkToShare(await listSpaceInvites(space.id), viewerId, nowMs());
        made = known ?? (await createSpaceInvite(space.id, { expiresInHours: SHARE_LINK_HOURS, maxUses: null }));
      } catch (caught) {
        toast(messageOf(caught, 'Could not make an invite link.'), 'error');
        return;
      }
      links.setData((current) => [made, ...(current ?? []).filter((link) => link.id !== made.id)]);
      void send(made, true);
    });
  }

  return { share, send, busy, uncopied };
}

// src/features/friends/InviteLinkButton.tsx
import { useState } from 'react';
import Button from '@/components/Button';
import { Notice } from '@/components/Layout';
import { inviteLink, shareInvite } from './invite';

/** Shares a student's own link. Where it can only be copied it says so, and where not even that works it spells the link out. */
export default function InviteLinkButton({ username, children }: { username: string; children: string }) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  async function send() {
    setCopyFailed(false);
    try {
      if ((await shareInvite(username)) !== 'copied') return;
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyFailed(true);
    }
  }

  return (
    <>
      <Button onClick={() => void send()} className="w-full">
        {copied ? 'Link copied' : children}
      </Button>
      {/* A button that changes its own words is not read out. */}
      <span role="status" className="sr-only">
        {copied && 'Link copied'}
      </span>
      {copyFailed && (
        <Notice tone="warning">
          Could not share it. Your link: <span className="select-all break-all font-medium">{inviteLink(username)}</span>
        </Notice>
      )}
    </>
  );
}

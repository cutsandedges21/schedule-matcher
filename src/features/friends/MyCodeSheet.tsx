// src/features/friends/MyCodeSheet.tsx
import { useEffect, useId, useRef, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import Icon from '@/components/Icon';
import type { Profile } from '@/domain/types';
import { inviteLink } from './invite';
import InviteLinkButton from './InviteLinkButton';
import QrCode from './QrCode';

/**
 * The student's invite link as a code, for a friend standing next to them.
 *
 * It opens from inside the navigation bars, so it is put on the page itself:
 * the desktop header blurs what is behind it, and that alone makes `fixed` mean
 * "inside the header" for everything in it.
 */
export default function MyCodeSheet({ profile, onClose }: { profile: Profile; onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useEffect(() => panel.current?.focus(), []);

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    // It is modal, so Tab goes round inside it.
    const buttons = panel.current!.querySelectorAll<HTMLElement>('button');
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    const at = document.activeElement;
    if (event.shiftKey && (at === first || at === panel.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && at === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return createPortal(
    <div
      data-testid="sheet-backdrop"
      className="fixed inset-0 z-50 flex touch-none items-end justify-center bg-black/70 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:items-center"
      onKeyDown={onKeyDown}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="flex max-h-full w-full max-w-md touch-pan-y flex-col gap-4 overflow-y-auto rounded-2xl bg-surface p-5 outline-none"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id={titleId} className="min-w-0 self-center">
            <span className="line-clamp-2 break-words text-heading font-medium">
              {profile.displayName ?? `@${profile.username}`}
            </span>
            {profile.displayName && <span className="block break-words text-base text-muted">@{profile.username}</span>}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-raised text-ink active:bg-high"
          >
            <Icon name="x" className="h-5 w-5" />
          </button>
        </div>

        {/* As big as the sheet is wide, but on a phone held sideways no taller
            than what the words and the button leave. */}
        <div className="mx-auto w-[min(100%,max(11rem,calc(100dvh-17rem)))]">
          <QrCode value={inviteLink(profile.username)} label="Your invite link as a QR code" />
        </div>

        <p className="text-center text-base text-muted">A friend scans this with their camera and taps Add friend.</p>

        <InviteLinkButton username={profile.username}>Share link</InviteLinkButton>
      </div>
    </div>,
    document.body
  );
}

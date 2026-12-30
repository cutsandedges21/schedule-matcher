// src/features/profile/ProfilePhoto.tsx
import { useEffect, useRef, useState } from 'react';
import Avatar from '@/components/Avatar';
import { useConfirm } from '@/components/ConfirmDialog';
import Icon from '@/components/Icon';
import { CLASS_COLORS, colorForClass } from '@/domain/color';
import { prepareAvatar } from '@/domain/image';
import { useAuth } from '@/features/auth/AuthProvider';
import { messageOf } from '@/lib/supabaseErrors';
import { removePhoto, savePhoto } from './api';
import { rememberPhoto, usePhoto } from './photos';

/** The colour behind this student's initials, as the browser works it out. */
function discColour(username: string): string {
  const probe = document.createElement('span');
  probe.className = (CLASS_COLORS[colorForClass(username)] ?? CLASS_COLORS.indigo).block;
  document.body.append(probe);
  const colour = getComputedStyle(probe).backgroundColor;
  probe.remove();
  return colour;
}

/** Waits until the browser has the picture, so swapping it in does not blink. */
const fetched = (url: string) =>
  new Promise<void>((resolve) => {
    const img = new Image();
    img.onload = img.onerror = () => resolve();
    img.src = url;
  });

/**
 * The student's own picture at the top of Settings, and the way to change it.
 *
 * The first tap dims it and shows a pencil; the second opens the phone's own
 * chooser. A tap anywhere else puts it back. The keyboard and screen readers
 * skip the first step: there, focus already shows the pencil and the label
 * already says what the button does.
 */
export default function ProfilePhoto() {
  const { profile, patchProfile } = useAuth();
  const confirm = useConfirm();
  const username = profile?.username ?? '';
  const photo = usePhoto(username);

  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('');

  const input = useRef<HTMLInputElement>(null);
  const picture = useRef<HTMLDivElement>(null);
  const remove = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!revealed) return;
    const inside = (target: EventTarget | null) =>
      picture.current?.contains(target as Node) || remove.current?.contains(target as Node);
    const onPointerDown = (event: PointerEvent) => {
      if (!inside(event.target)) setRevealed(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setRevealed(false);
    };
    const onFocusIn = (event: FocusEvent) => {
      if (!inside(event.target)) setRevealed(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('focusin', onFocusIn);
    };
  }, [revealed]);

  if (!profile) return null;
  const { id } = profile;

  function handleClick(event: React.MouseEvent) {
    if (busy) return;
    setError(null);
    // A click with no pointer behind it is the keyboard or a screen reader.
    if (revealed || event.detail === 0) {
      input.current?.click();
      return;
    }
    setRevealed(true);
    setStatus('Tap again to choose a photo.');
  }

  const revealOnKeyboard = (event: React.FocusEvent) => {
    if (event.target.matches(':focus-visible')) setRevealed(true);
  };

  async function run(work: () => Promise<string>, fallback: string) {
    setError(null);
    setRevealed(false);
    setBusy(true);
    try {
      setStatus(await work());
    } catch (caught) {
      setStatus('');
      setError(messageOf(caught, fallback));
    } finally {
      setBusy(false);
    }
  }

  async function handlePick(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Emptied so that picking the same file again still counts as a change.
    event.target.value = '';
    if (!file) return;

    let shown: string | null = null;
    await run(async () => {
      setStatus('Uploading your photo.');
      const blob = await prepareAvatar(file, discColour(username));
      shown = URL.createObjectURL(blob);
      setPreview(shown);
      const url = await savePhoto(id, blob);
      await fetched(url);
      rememberPhoto(username, url);
      patchProfile({ avatarUrl: url });
      return 'Your photo is updated.';
    }, 'Could not upload your photo. Try again.');
    setPreview(null);
    if (shown) URL.revokeObjectURL(shown);
  }

  async function handleRemove() {
    const sure = await confirm({
      title: 'Remove your photo?',
      body: 'Everyone will see your initials instead.',
      confirmLabel: 'Remove',
      destructive: true,
    });
    if (!sure) return;
    await run(async () => {
      setStatus('Removing your photo.');
      await removePhoto(id);
      rememberPhoto(username, null);
      patchProfile({ avatarUrl: null });
      return 'Your photo is removed.';
    }, 'Could not remove your photo. Try again.');
  }

  const dimmed = revealed || busy;

  return (
    <>
      <div ref={picture} className="relative shrink-0">
        <button
          type="button"
          onClick={handleClick}
          onFocus={revealOnKeyboard}
          aria-label={photo ? 'Change your photo' : 'Add a photo'}
          aria-busy={busy}
          className="grid rounded-full bg-ground"
        >
          <span
            className={`grid transition-opacity duration-150 motion-reduce:transition-none ${dimmed ? 'opacity-40' : '[@media(hover:hover)]:hover:opacity-80'}`}
          >
            <Avatar username={username} size="xl" preview={preview} />
          </span>
          {dimmed && (
            <span aria-hidden className="absolute inset-0 grid place-items-center text-ink">
              {busy ? (
                <span className="h-7 w-7 animate-spin rounded-full border-[3px] border-raised border-t-ink" />
              ) : (
                <Icon name="pencil" className="h-7 w-7" />
              )}
            </span>
          )}
        </button>

        <input
          ref={input}
          type="file"
          accept="image/*"
          onChange={(event) => void handlePick(event)}
          aria-label="Photo"
          className="hidden"
        />

        {/* Under the picture rather than a toast: it says what to do next, and
            it stays until the next tap. */}
        {error && (
          <p
            role="alert"
            className="absolute left-0 top-full z-10 mt-2 w-64 rounded-xl bg-coral-dim px-4 py-3 text-sm text-coral"
          >
            {error}
          </p>
        )}
        <span role="status" className="sr-only">
          {status}
        </span>
      </div>

      {/* Last in the row, after the name. Always there for a screen reader and
          the Tab key; on screen only while the picture is being changed. */}
      {photo && !busy && (
        <button
          ref={remove}
          type="button"
          onClick={() => void handleRemove()}
          onFocus={revealOnKeyboard}
          aria-label="Remove your photo"
          className={
            revealed
              ? 'order-last min-h-11 shrink-0 rounded-full px-3 text-base text-muted underline underline-offset-4 hover:text-ink'
              : 'sr-only'
          }
        >
          Remove
        </button>
      )}
    </>
  );
}

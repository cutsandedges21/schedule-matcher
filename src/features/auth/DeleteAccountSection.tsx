// src/features/auth/DeleteAccountSection.tsx
import { useState } from 'react';
import { cn } from '@/lib/cn';
import Button from '@/components/Button';
import { inputClassName } from '@/components/Field';
import { Notice } from '@/components/Layout';
import { useAuth } from './AuthProvider';
import { deleteAccount } from './deleteAccount';

const WORDS = {
  en: {
    open: 'Delete my account',
    title: 'Delete your account?',
    body: 'Your profile, your schedule, your plans, your friends and the files you shared are deleted for good. This can’t be undone.',
    type: ['Type ', ' to confirm.'],
    label: (username: string) => `Type ${username} to confirm account deletion`,
    cancel: 'Cancel',
    go: 'Delete forever',
    going: 'Deleting…',
    failed: null,
  },
  fr: {
    open: 'Supprimer mon compte',
    title: 'Supprimer votre compte?',
    body: 'Votre profil, votre horaire, vos plans, vos amis et les fichiers que vous avez partagés sont supprimés pour de bon. C’est irréversible.',
    type: ['Tapez ', ' pour confirmer.'],
    label: (username: string) => `Tapez ${username} pour confirmer la suppression du compte`,
    cancel: 'Annuler',
    go: 'Supprimer pour toujours',
    going: 'Suppression…',
    failed: 'Impossible de supprimer votre compte. Vérifiez votre connexion et réessayez.',
  },
};

/** The button, and what it opens: their username typed out before anything is deleted. */
export default function DeleteAccount({ lang = 'en', className }: { lang?: 'en' | 'fr'; className?: string }) {
  const { profile } = useAuth();
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const words = WORDS[lang];
  const username = profile?.username ?? '';
  const canDelete = typed.trim().toLowerCase() === username && !deleting;

  async function handleDelete() {
    setError(null);
    setDeleting(true);
    try {
      await deleteAccount();
      // deleteAccount clears the local session; AuthProvider's
      // onAuthStateChange drops `session`, and RequireAuth redirects to
      // /login on the next render. No manual navigate needed.
    } catch (caught) {
      setError(words.failed ?? (caught instanceof Error ? caught.message : 'We could not delete your account.'));
      setDeleting(false);
    }
  }

  if (!confirming) {
    return (
      <Button data-tour="delete-account" variant="ghost" size="sm" onClick={() => setConfirming(true)} className={cn('text-coral', className)}>
        {words.open}
      </Button>
    );
  }
  return (
    <section className="flex flex-col gap-4 rounded-2xl bg-surface p-5">
      <div>
        <h2 className="text-heading font-medium text-coral">{words.title}</h2>
        <p className="mt-1 text-base text-muted">{words.body}</p>
      </div>
      <label className="text-sm text-muted">
        {words.type[0]}
        <span className="font-semibold text-ink">{username}</span>
        {words.type[1]}
        <input
          type="text"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          disabled={deleting}
          aria-label={words.label(username)}
          className={`mt-1.5 ${inputClassName}`}
        />
      </label>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex gap-2">
        <Button
          variant="secondary"
          disabled={deleting}
          onClick={() => {
            setConfirming(false);
            setTyped('');
            setError(null);
          }}
          className="flex-1"
        >
          {words.cancel}
        </Button>
        <Button variant="danger" disabled={!canDelete} onClick={() => void handleDelete()} className="flex-1">
          {deleting ? words.going : words.go}
        </Button>
      </div>
    </section>
  );
}

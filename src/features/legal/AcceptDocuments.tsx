// src/features/legal/AcceptDocuments.tsx
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/features/auth/AuthProvider';
import DeleteAccount from '@/features/auth/DeleteAccountSection';
import Button from '@/components/Button';
import { CheckboxField } from '@/components/Field';
import Icon from '@/components/Icon';
import Spinner from '@/components/Spinner';
import { askLater, rememberAccepted } from './acceptance';
import { LEGAL_VERSION, LegalDocument, WHAT_CHANGED, type Lang } from './LegalLayout';
import { PrivacyEn, PrivacyFr } from './PrivacyPage';
import { TermsEn, TermsFr } from './TermsPage';
import { useHandOver } from '@/lib/useHandOver';

const DOCUMENTS = [
  {
    id: 'privacy',
    titleEn: 'Privacy Policy',
    titleFr: 'Politique de confidentialité',
    text: { en: <PrivacyEn />, fr: <PrivacyFr /> } satisfies Record<Lang, ReactNode>,
    acceptEn: 'I have read and accept the Privacy Policy',
    acceptFr: 'J’ai lu et j’accepte la Politique de confidentialité',
  },
  {
    id: 'terms',
    titleEn: 'Terms of Service',
    titleFr: 'Conditions d’utilisation',
    text: { en: <TermsEn />, fr: <TermsFr /> } satisfies Record<Lang, ReactNode>,
    acceptEn: 'I have read and accept the Terms of Service',
    acceptFr: 'J’ai lu et j’accepte les Conditions d’utilisation',
  },
] as const;
type DocumentId = (typeof DOCUMENTS)[number]['id'];

const WORDS = {
  en: {
    of: (n: number) => `${n} of ${DOCUMENTS.length}`,
    back: 'Back to the Privacy Policy',
    scroll: 'Scroll to the end first.',
    done: 'You’ve reached the end.',
    next: 'Continue',
    saving: 'Saving…',
    failed: 'Could not save that. Check your connection and try again.',
    leave: 'Don’t accept? Sign out',
    changed: 'What changed',
  },
  fr: {
    of: (n: number) => `${n} sur ${DOCUMENTS.length}`,
    back: 'Retour à la Politique de confidentialité',
    scroll: 'Faites d’abord défiler jusqu’à la fin.',
    done: 'Vous êtes à la fin.',
    next: 'Continuer',
    saving: 'Enregistrement…',
    failed: 'Impossible d’enregistrer. Vérifiez votre connexion et réessayez.',
    leave: 'Vous n’acceptez pas? Déconnexion',
    changed: 'Ce qui a changé',
  },
};

/**
 * A language, the privacy policy and then the terms. Each document is read to
 * its end before it can be accepted, and nothing else opens before both are.
 * New students get this right after the account is made. Everyone else gets it
 * when they next open the app after LEGAL_VERSION changed, told what is new.
 * What was accepted is kept (0032_policy_acceptances.sql), so a reload, or the
 * app on the home screen, does not ask twice.
 */
export default function AcceptDocuments({ older = false, onDone }: { older?: boolean; onDone: () => void }) {
  const { session } = useAuth();
  const userId = session!.user.id;
  /** Null until we know what they accepted before. */
  const [at, setAt] = useState<number | null>(null);
  /** Null until they choose. */
  const [lang, setLang] = useState<Lang | null>(null);
  /** The texts whose end they have seen. English and French are two texts. */
  const [read, setRead] = useState<ReadonlySet<string>>(new Set());
  const [accepted, setAccepted] = useState<ReadonlySet<DocumentId>>(new Set());

  useEffect(() => {
    let here = true;
    void supabase
      .from('policy_acceptances')
      .select('document, language')
      .eq('user_id', userId)
      .eq('version', LEGAL_VERSION)
      .then(({ data, error }) => {
        if (!here) return;
        // Their app is behind this. A bad connection must not keep them out of it.
        if (error && older) {
          askLater(userId);
          onDone();
          return;
        }
        // For someone new, not knowing is asking again, which does no harm.
        const rows = (data ?? []) as { document: DocumentId; language: Lang }[];
        const before = new Set(rows.map((row) => row.document));
        const next = DOCUMENTS.findIndex(({ id }) => !before.has(id));
        setAccepted(before);
        if (next === -1) {
          rememberAccepted(userId);
          onDone();
        } else {
          setLang(rows[0]?.language ?? null);
          setAt(next);
        }
      });
    return () => {
      here = false;
    };
  }, [userId, older, onDone]);

  const id = at === null ? null : DOCUMENTS[at].id;
  const onRead = useCallback(() => setRead((before) => new Set(before).add(`${id}:${lang}`)), [id, lang]);

  if (at === null || id === null) return <Spinner />;
  if (lang === null) return <ChooseLanguage older={older} onChoose={setLang} />;

  async function accept(): Promise<boolean> {
    if (!accepted.has(id!)) {
      const { error } = await supabase.from('policy_acceptances').insert({ document: id!, version: LEGAL_VERSION, language: lang });
      // 23505: it was saved before, by a try that never got the answer or in another tab.
      if (error && error.code !== '23505') return false;
      setAccepted((before) => new Set(before).add(id!));
    }
    if (at! + 1 < DOCUMENTS.length) {
      setAt(at! + 1);
    } else {
      rememberAccepted(userId);
      onDone();
    }
    return true;
  }

  return (
    <Reader
      key={`${id}:${lang}`}
      index={at}
      older={older}
      lang={lang}
      onLang={setLang}
      read={read.has(`${id}:${lang}`)}
      onRead={onRead}
      accepted={accepted.has(id)}
      onAccept={accept}
      onBack={at > 0 ? () => setAt(at - 1) : undefined}
    />
  );
}

/**
 * Before the first document, in both languages, French first: they are never
 * shown an English contract without having had the French one to choose.
 */
function ChooseLanguage({ older, onChoose }: { older: boolean; onChoose: (lang: Lang) => void }) {
  const { signOut } = useAuth();
  const page = useHandOver<HTMLElement>();
  return (
    <main
      ref={page}
      className="mx-auto flex min-h-dvh max-w-md flex-col gap-8 px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(2.5rem,env(safe-area-inset-top))]"
    >
      <h1 className="flex flex-col gap-1 text-title font-medium">
        <span lang="fr">{older ? 'Nos conditions ont changé' : 'Avant de commencer'}</span>
        <span lang="en" className="text-muted">
          {older ? 'Our terms changed' : 'Before you start'}
        </span>
      </h1>
      <div className="flex flex-col gap-4 text-base">
        <p lang="fr">Lisez et acceptez la politique de confidentialité et les conditions d’utilisation. En quelle langue?</p>
        <p lang="en" className="text-muted">
          Read and accept the privacy policy and the terms of service. In which language?
        </p>
      </div>
      <div className="mt-auto flex flex-col gap-2">
        <Button lang="fr" onClick={() => onChoose('fr')} className="w-full">
          Lire en français
        </Button>
        <Button lang="en" onClick={() => onChoose('en')} className="w-full">
          Read in English
        </Button>
        <Button variant="ghost" onClick={() => void signOut()} className="w-full">
          <span lang="fr">Déconnexion</span>
          <span aria-hidden>&nbsp;/&nbsp;</span>
          <span lang="en">Sign out</span>
        </Button>
      </div>
    </main>
  );
}

interface ReaderProps {
  index: number;
  older: boolean;
  lang: Lang;
  onLang: (lang: Lang) => void;
  read: boolean;
  onRead: () => void;
  /** They came back to one they already accepted. */
  accepted: boolean;
  onAccept: () => Promise<boolean>;
  onBack?: () => void;
}

/** One document, with the bar to accept it. A new one for each text, so each starts at its top with an empty box. */
function Reader({ index, older, lang, onLang, read, onRead, accepted, onAccept, onBack }: ReaderProps) {
  const { signOut } = useAuth();
  const document_ = DOCUMENTS[index];
  const words = WORDS[lang];
  const [ticked, setTicked] = useState(accepted);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const open = read || accepted;

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    title.current?.focus({ preventScroll: true });
  }, []);

  // The end is seen once it is above the bar, not while it is still behind it.
  useEffect(() => {
    if (open) return;
    function look() {
      const covered = bar.current?.getBoundingClientRect();
      if (!covered?.height || !end.current) return;
      if (end.current.getBoundingClientRect().top <= covered.top + 4) onRead();
    }
    look();
    window.addEventListener('scroll', look, { passive: true });
    window.addEventListener('resize', look);
    return () => {
      window.removeEventListener('scroll', look);
      window.removeEventListener('resize', look);
    };
  }, [open, onRead]);

  /** The terms link to the privacy policy, which is one step back. Its own page would lose their place. */
  function onLink(event: MouseEvent) {
    const link = (event.target as Element).closest('a[href="/privacy"]');
    if (!link || !onBack || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    onBack();
  }

  async function next() {
    setSaving(true);
    setFailed(false);
    if (await onAccept()) return;
    setSaving(false);
    setFailed(true);
  }

  return (
    <main lang={lang} className="mx-auto flex min-h-dvh max-w-2xl flex-col px-6 pt-[max(1rem,env(safe-area-inset-top))]">
      <div className="flex flex-col gap-6" onClickCapture={onLink}>
        <LegalDocument
          titleEn={document_.titleEn}
          titleFr={document_.titleFr}
          titleRef={title}
          lang={lang}
          onLang={onLang}
          corner={
            <div className="flex items-center gap-3">
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  aria-label={words.back}
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-ink active:bg-raised"
                >
                  <Icon name="arrow-left" className="h-5 w-5" />
                </button>
              )}
              <p className="text-base text-muted">{words.of(index + 1)}</p>
            </div>
          }
        >
          {older && index === 0 && (
            <section className="flex flex-col gap-2 rounded-2xl bg-surface p-5">
              <h2 className="text-lg font-medium">{words.changed}</h2>
              <ul className="flex list-disc flex-col gap-2 pl-5 text-base marker:text-muted">
                {WHAT_CHANGED[lang].map((change) => (
                  <li key={change}>{change}</li>
                ))}
              </ul>
            </section>
          )}
          {document_.text[lang]}
        </LegalDocument>
      </div>
      <div className="my-4 flex flex-col items-start">
        <Button variant="ghost" onClick={() => void signOut()} className="px-0">
          {words.leave}
        </Button>
        {/* Settings is behind this, and someone who says no may want out for good. */}
        {older && <DeleteAccount lang={lang} className="px-0" />}
      </div>
      <div ref={end} />

      <div
        ref={bar}
        className="sticky bottom-0 z-10 -mx-6 mt-auto border-t border-line bg-ground px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2"
      >
        <CheckboxField
          label={lang === 'fr' ? document_.acceptFr : document_.acceptEn}
          description={open ? words.done : words.scroll}
          checked={ticked}
          disabled={!open || saving}
          onChange={(event) => setTicked(event.target.checked)}
        />
        {failed && (
          <p role="alert" className="pb-1 text-base text-coral">
            {words.failed}
          </p>
        )}
        <Button onClick={() => void next()} disabled={!ticked || saving} className="mt-2 w-full">
          {saving ? words.saving : words.next}
        </Button>
      </div>
    </main>
  );
}

// src/features/legal/LegalLayout.tsx
import { useState, type ReactNode, type Ref } from 'react';
import { Link } from 'react-router-dom';
import { buttonClassName } from '../../components/Button';
import Icon from '../../components/Icon';

/**
 * The operator, the address students can reach them at, and the governing law.
 *
 * **One person, deliberately.** `OPERATOR_NAME` is not a credits line — it
 * names who is legally accountable for the service and for the personal
 * information it holds. Andreas Retsinas is a founder and belongs in About;
 * naming him here would attach Law 25 obligations to someone who does not
 * operate anything. See §8.1 of
 * docs/superpowers/specs/2026-08-17-monetization-design.md.
 *
 * `CONTACT_EMAIL` has to stay monitored. Quebec's Law 25 obliges an actual
 * response to access and deletion requests, and an unread inbox is a breach of
 * it rather than an oversight.
 *
 * Both jurisdiction usages read "governed by the laws of {JURISDICTION}", so
 * the string has to complete that sentence — hence the long form rather than
 * bare "Quebec". `JURISDICTION_FR` completes the equivalent French sentence
 * and is not a literal translation of `JURISDICTION` — the sentence shapes
 * differ, so translate the whole clause, never assemble it from the English
 * fragment.
 *
 * They are also the person in charge of the protection of personal information
 * under Law 25, whose title and address must be on the site: privacy clause 2.2.
 *
 * Bump LAST_UPDATED_EN and LAST_UPDATED_FR together whenever the wording of
 * either document changes, in either language — a language toggle that shows
 * two different "last amended" dates for what is supposed to be one agreement
 * is a bug, not a translation nuance.
 *
 * LEGAL_VERSION is the same day. It is saved with each acceptance, and a new
 * one asks every student again the next time they open the app. WHAT_CHANGED is
 * what they are told first, so it changes with it, in both languages.
 */
export const OPERATOR_NAME = 'Mossimo Bianco';
export const CONTACT_EMAIL = 'schedulematcher.info@gmail.com';
export const JURISDICTION = 'the Province of Quebec and the federal laws of Canada applicable therein';
export const JURISDICTION_FR = "la province de Québec et les lois fédérales du Canada qui s'y appliquent";

export const LEGAL_VERSION = '2027-01-02';
export const LAST_UPDATED_EN = 'January 2, 2027';
export const LAST_UPDATED_FR = '2 janvier 2027';

export type Lang = 'en' | 'fr';

// The first two are from January 1 and 2. The rest came on December 31, and most students have not seen them yet.
export const WHAT_CHANGED: Record<Lang, readonly string[]> = {
  en: [
    'Invite links open before signing in. A space’s link shows its name, type and number of members. Your own link shows your username and the photo you added, if any.',
    'If you add the app to your home screen during sign-up, it remembers the invite you came from.',
    'Spaces can hold files now. Everyone in the space can open them, so upload only what you may share.',
    'Supabase stores the data, in the United States, and is responsible for the security of its servers. As far as the law allows, Schedule Matcher is not liable for a breach there.',
    'Local businesses can pay to be suggested when your group picks a time. They get totals, never names.',
    'A screenshot of your schedule is read on your own device now. It is no longer sent to Google.',
  ],
  fr: [
    'Les liens d’invitation s’ouvrent avant la connexion. Celui d’un groupe montre son nom, son type et son nombre de membres. Le vôtre montre votre nom d’utilisateur et la photo que vous avez ajoutée, s’il y en a une.',
    'Si vous ajoutez l’application à l’écran d’accueil pendant l’inscription, elle se souvient de l’invitation qui vous a amené.',
    'Les groupes peuvent maintenant contenir des fichiers. Tous les membres du groupe peuvent les ouvrir : téléversez seulement ce que vous avez le droit de partager.',
    'Supabase conserve les données, aux États-Unis, et est responsable de la sécurité de ses serveurs. Dans la mesure permise par la loi, Schedule Matcher n’est pas responsable d’une atteinte à la sécurité qui y survient.',
    'Des commerces locaux peuvent payer pour être suggérés quand votre groupe choisit une heure. Ils reçoivent des totaux, jamais de noms.',
    'Une capture d’écran de votre horaire est maintenant lue sur votre propre appareil. Elle n’est plus envoyée à Google.',
  ],
};

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="mt-2 text-heading font-medium">{title}</h2>
      {children}
    </section>
  );
}

export function P({ children }: { children: ReactNode }) {
  return <p className="text-base leading-relaxed text-body">{children}</p>;
}

/**
 * A numbered clause with a hanging indent, so the number sits in its own
 * column and wrapped lines align under the text rather than under the number.
 * Numbering is written out by hand rather than generated: these are cited in
 * correspondence ("clause 9.2"), so a number must never move because a
 * paragraph was inserted above it — in either language. The English and
 * French bodies of this document must carry identical clause numbers for the
 * same reason: a reader citing "clause 9.2" needs that to mean the same
 * provision regardless of which language they read it in.
 */
export function Clause({ n, children }: { n: string; children: ReactNode }) {
  return (
    <p className="grid grid-cols-[2.75rem_1fr] text-base leading-relaxed text-body">
      <span className="tabular-nums text-faint">{n}</span>
      <span>{children}</span>
    </p>
  );
}

export function List({ children }: { children: ReactNode }) {
  return (
    <ul className="flex list-disc flex-col gap-2 pl-5 text-base leading-relaxed text-body">
      {children}
    </ul>
  );
}

interface DocumentProps {
  titleEn: string;
  titleFr: string;
  lang: Lang;
  onLang: (lang: Lang) => void;
  /** Across from the language button. */
  corner: ReactNode;
  titleRef?: Ref<HTMLHeadingElement>;
  children: ReactNode;
}

/** The document itself, the same on its own page and while a new student reads it (AcceptDocuments.tsx). */
export function LegalDocument({ titleEn, titleFr, lang, onLang, corner, titleRef, children }: DocumentProps) {
  const isFr = lang === 'fr';
  return (
    <>
      <header className="flex flex-col gap-5">
        <div className="flex items-center justify-between gap-3">
          {corner}
          <button
            type="button"
            onClick={() => onLang(isFr ? 'en' : 'fr')}
            className={buttonClassName('secondary', 'shrink-0', 'sm')}
          >
            {isFr ? 'English' : 'Français'}
          </button>
        </div>
        <div>
          <h1 ref={titleRef} tabIndex={titleRef ? -1 : undefined} className="text-title font-medium outline-none">
            {isFr ? titleFr : titleEn}
          </h1>
          <p className="mt-2 text-base text-muted">
            {isFr ? `Dernière mise à jour le ${LAST_UPDATED_FR}` : `Last updated ${LAST_UPDATED_EN}`}
          </p>
        </div>
      </header>

      <div className="flex flex-col gap-6">{children}</div>

      <footer className="mt-2 border-t border-line pt-4">
        <p className="text-sm text-muted">
          {isFr ? (
            <>
              Des questions? Communiquez avec {OPERATOR_NAME} à {CONTACT_EMAIL}.
            </>
          ) : (
            <>
              Questions? Contact {OPERATOR_NAME} at {CONTACT_EMAIL}.
            </>
          )}
        </p>
      </footer>
    </>
  );
}

interface Props {
  titleEn: string;
  titleFr: string;
  /** Render-prop so the page's clause content can switch language too, not just the chrome. */
  children: (lang: Lang) => ReactNode;
}

/**
 * Legal pages render outside the phone-only wall (see App.tsx) so they are
 * readable from any device — a policy nobody can open on a laptop is not much
 * of a policy. That is also why this layout carries its own header instead of
 * relying on AppShell's bottom nav, which only exists for signed-in users.
 *
 * **Defaults to English.** The app's UI is English-only today and its current
 * users are all at English CEGEPs, so opening straight into French would be a
 * language nobody asked for on every other screen. The toggle exists so
 * French is genuinely available, which is what the Charter requires — it does
 * not require French to load first. The choice does not persist across visits
 * by design: each visit re-presents the same default rather than silently
 * remembering a choice made once.
 */
export default function LegalLayout({ titleEn, titleFr, children }: Props) {
  const [lang, setLang] = useState<Lang>('en');

  return (
    <main lang={lang} className="mx-auto flex min-h-dvh max-w-2xl flex-col gap-6 px-5 pb-24 pt-[max(1rem,env(safe-area-inset-top))]">
      <LegalDocument
        titleEn={titleEn}
        titleFr={titleFr}
        lang={lang}
        onLang={setLang}
        corner={
          <Link
            to="/settings"
            aria-label={lang === 'fr' ? 'Retour' : 'Back'}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-ink active:bg-raised"
          >
            <Icon name="arrow-left" className="h-5 w-5" />
          </Link>
        }
      >
        {children(lang)}
      </LegalDocument>
    </main>
  );
}

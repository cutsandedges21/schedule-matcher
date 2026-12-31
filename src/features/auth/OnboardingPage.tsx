import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { usernameSchema } from '@/domain/schema';
import { detectInstallPlatform } from '@/domain/platform';
import { iconNeedsReload } from '@/lib/appIcon';
import { isStandalone } from '@/lib/installPrompt';
import { isAppleTouch } from '@/lib/push';
import { newCopyStaysIn, useSignInCode } from '@/lib/staySignedIn';
import { useAuth } from './AuthProvider';
import { consumeRedirect } from './redirect';
import { useUsernameCheck } from './useUsernameCheck';
import Button from '@/components/Button';
import InstallInstructions from '@/components/InstallInstructions';
import Icon from '@/components/Icon';
import { PageHeader } from '@/components/Layout';
import StickyAction from '@/components/StickyAction';
import CollegeButtons from '@/features/school/CollegeButtons';
import AcceptDocuments from '@/features/legal/AcceptDocuments';
import { useTour } from '@/features/tour/TourHost';
import AboutIntro from './AboutIntro';
import IconStep from './IconStep';
import IntroQuestions from './IntroQuestions';

/**
 * A 23505 on the profile insert means one of two things: the *username* is
 * taken (unique index), or the profile *row itself* already exists
 * (primary-key collision on `id` — a previous attempt actually succeeded, or
 * another tab finished onboarding first). Blaming the username for the second
 * case is untrue and unrecoverable: the student retypes any username and it
 * reports "taken" every time, with no way out.
 *
 * We ask the database which it was rather than pattern-matching the error
 * text, so this cannot silently break if PostgREST rewords its messages.
 */
async function profileExists(userId: string): Promise<boolean> {
  const { data } = await supabase
    .from('profiles')
    .select('id')
    .eq('id', userId)
    .maybeSingle();
  return data !== null;
}

const TAKEN = 'That username is taken. Try another.';

const STEPS = ['icon', 'install', 'intro', 'questions', 'username'] as const;
type Step = (typeof STEPS)[number];

/**
 * How far they got. Survives the reload between picking an icon and adding the
 * app, and any other: a phone throws a tab away while its owner is off reading
 * a message, and starting over is where people give up.
 */
const STEP_KEY = 'sm:onboarding-step';

function savedStep(): Step | null {
  try {
    const saved = sessionStorage.getItem(STEP_KEY);
    return STEPS.find((step) => step === saved) ?? null;
  } catch {
    return null;
  }
}

function saveStep(step: Step | null): void {
  try {
    if (step) sessionStorage.setItem(STEP_KEY, step);
    else sessionStorage.removeItem(STEP_KEY);
  } catch {
    /* Private windows can refuse. A reload then starts over. */
  }
}

function firstStep(): Step {
  // A computer has no home screen, so there both of the first two are left out.
  const hasHomeScreen = detectInstallPlatform(navigator.userAgent) !== null || isAppleTouch();
  const toInstall = hasHomeScreen && !isStandalone();
  const saved = savedStep();
  if (saved && (toInstall || STEPS.indexOf(saved) >= STEPS.indexOf('intro'))) return saved;
  return toInstall ? 'icon' : 'intro';
}

export default function OnboardingPage() {
  const { session, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [school, setSchool] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [schoolError, setSchoolError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  /** The privacy policy and the terms come before every step, also for someone who comes back halfway. */
  const [accepted, setAccepted] = useState(false);
  const afterDocuments = useCallback(() => setAccepted(true), []);
  /**
   * icon → install → intro → questions → username, then the tutorial. The icon
   * comes before the app is added because a phone keeps the one it was added
   * with. Install leads, so that everything after it happens in the app the
   * student is actually going to keep using.
   *
   * On iPhone a home-screen app gets its own storage container, separate from
   * Safari's, so anyone who follows the instructions and switches over arrives
   * signed out and finishes onboarding in the installed app. With the intro
   * first that meant sitting through the prologue and the questions in Safari
   * and then doing both again in the app; leading with install means they see
   * it once, in the right place. Picking a username still happens after the
   * move for the same reason it always did.
   *
   * Anyone already running from an icon starts at the intro — there is nothing
   * to install, and that includes someone who installed midway through a
   * previous attempt and has come back through the installed app.
   */
  const [step, setStep] = useState<Step>(firstStep);
  useEffect(() => saveStep(step), [step]);

  const nameIs = useUsernameCheck(username, session?.user.id);

  // Fetched while they are still reading, so the tutorial opens right on Finish.
  const tour = useTour();
  useEffect(() => tour?.preload(), [tour]);

  // Only Apple's browsers know this word, and only there is the new copy signed out.
  useSignInCode(step === 'install' && 'standalone' in navigator, true);

  /**
   * Where to go when onboarding finishes — captured the moment the profile is
   * saved. `RequireAuth` clears the pending redirect as soon as a profile
   * exists, so reading it later would silently drop the invite link that sent
   * them here.
   */
  const destination = useRef('/');

  function finish() {
    saveStep(null);
    if (tour) void tour.start({ returnTo: destination.current, fresh: true });
    else navigate(destination.current, { replace: true });
  }

  /**
   * Stable identity: AboutIntro keys its beat timer off this, and a fresh arrow
   * every render would keep restarting the current beat.
   */
  // The prologue now hands off to the questions, not straight to the username.
  const afterIntro = useCallback(() => setStep('questions'), []);

  /** Stable for the same reason afterIntro is. */
  const afterQuestions = useCallback(() => setStep('username'), []);

  /** The username is the last step, so saving it ends onboarding. */
  async function afterProfileSaved() {
    destination.current = consumeRedirect();
    await refreshProfile();
    finish();
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    // Both at once, so fixing one does not uncover the other.
    const parsed = usernameSchema.safeParse(username.trim().toLowerCase());
    setError(parsed.success ? null : parsed.error.issues[0].message);
    setSchoolError(school ? null : 'Pick your college to finish.');
    if (!parsed.success || !school || nameIs === 'taken') return;

    setSaving(true);
    const { error: insertError } = await supabase.from('profiles').insert({
      id: session!.user.id,
      username: parsed.data,
      display_name: session!.user.user_metadata.full_name ?? null,
      avatar_url: session!.user.user_metadata.avatar_url ?? null,
      school,
    });

    if (insertError) {
      if (insertError.code === '23505' && (await profileExists(session!.user.id))) {
        // Their profile already exists — not a bad username, just a
        // recoverable state. Pick up the existing profile and continue.
        await afterProfileSaved();
        return;
      }
      setSaving(false);
      setError(
        insertError.code === '23505'
          ? TAKEN
          : 'Could not save your username. Try again.'
      );
      return;
    }

    await afterProfileSaved();
  }

  function afterIcon() {
    // Written now rather than after the next draw: the reload does not wait.
    saveStep('install');
    if (!iconNeedsReload()) setStep('install');
  }

  if (!accepted) return <AcceptDocuments onDone={afterDocuments} />;

  if (step === 'icon') return <IconStep onPicked={afterIcon} />;

  if (step === 'install') {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col px-6 pt-[max(2.5rem,env(safe-area-inset-top))]">
        {/*
          A concrete consequence rather than an adjective. "Convenient" persuades
          nobody; what is true of a bookmark buried in a tab list, and every
          student has watched happen, is that you stop opening it.

          What is deliberately *not* claimed is that installing keeps you signed
          in — on iPhone the opposite is true, and the panel below says so.
        */}
        <PageHeader
          title="Add it to your home screen"
          subtitle="Ten seconds. A tab you have to hunt for is a tab you stop opening."
        />

        <div className="mt-7 flex-1">
          <InstallInstructions />
        </div>

        {/* On iPhone a home-screen app gets its own storage container, separate
            from Safari's, so a student who adds the app here and switches to it
            arrives signed out and does the rest — intro and username — there
            instead. Saying so turns a "wait, it lost me" moment into an
            expected one. Android shares storage with Chrome, hence "might". */}
        <p className="mt-6 text-sm text-muted">
          Then open Schedule Matcher from your home screen and finish there.{' '}
          {newCopyStaysIn() ? 'You should already be signed in.' : 'You might have to sign in once more.'}
        </p>

        <StickyAction>
          <Button onClick={() => setStep('intro')} className="w-full">
            I&rsquo;ve added it
          </Button>

          {/*
            The escape stays, quietly. The app is a PWA and genuinely does work in
            a browser, so a button claiming otherwise would be a lie — and on iOS
            only Safari and Chrome can install at all, so a student in an in-app
            browser (Instagram, Snapchat) physically cannot complete this step.
            Removing the way out would strand exactly those people on the screen
            before they have an account.
          */}
          <Button variant="ghost" onClick={() => setStep('intro')} className="mt-1 w-full">
            Skip, use it in the browser
          </Button>
        </StickyAction>
      </main>
    );
  }

  if (step === 'intro') {
    return <AboutIntro onDone={afterIntro} />;
  }

  if (step === 'questions') {
    return <IntroQuestions onDone={afterQuestions} />;
  }

  const problem = error ?? (nameIs === 'taken' ? TAKEN : null);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-6 pt-[max(2.5rem,env(safe-area-inset-top))]">
      <PageHeader title="Pick a username" subtitle="It’s how friends find you." />

      <form onSubmit={handleSubmit} className="mt-7 flex flex-1 flex-col">
        <label htmlFor="username" className="sr-only">Username</label>
        <div className="flex items-center rounded-xl border-2 border-transparent bg-raised px-4 text-xl transition-colors focus-within:border-ink">
          <span className="text-faint">@</span>
          <input
            id="username"
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
              setError(null);
            }}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="moss_b21"
            aria-describedby="username-help"
            className="h-[60px] w-full bg-transparent px-1.5 outline-none"
            style={{ fontSize: '1.25rem' }}
          />
          {!problem && nameIs === 'free' && <Icon name="check" className="h-5 w-5 shrink-0" />}
        </div>
        <p id="username-help" role="status" className={`mt-2 ${problem ? 'text-base text-coral' : 'text-sm text-muted'}`}>
          {problem ?? (nameIs === 'free' ? 'Nobody has that one yet.' : 'Lowercase letters, numbers and underscores.')}
        </p>

        {/* Required: breaks and days off come from it, here and on friends' screens. */}
        <fieldset className="mt-8" aria-describedby="school-help">
          <legend className="text-heading font-medium">Your college</legend>
          {schoolError ? (
            <p id="school-help" role="alert" className="mt-1 text-base text-coral">{schoolError}</p>
          ) : (
            <p id="school-help" className="mt-1 text-sm text-muted">Adds your term dates and days off. Friends can see it.</p>
          )}
          <CollegeButtons
            picked={school}
            onPick={(id) => {
              setSchool(id);
              setSchoolError(null);
            }}
          />
        </fieldset>

        <StickyAction>
          <Button type="submit" disabled={saving} className="w-full">
            {saving ? 'Saving…' : 'Finish'}
          </Button>
        </StickyAction>
      </form>
    </main>
  );
}

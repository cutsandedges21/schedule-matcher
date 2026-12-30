// src/features/marketing/WifiPage.tsx
import { Link } from 'react-router-dom';
import Button from '@/components/Button';
import Face from '@/components/Face';
import { signInWithGoogle } from '@/features/auth/signIn';

/**
 * The landing page for a QR code printed on posters disguised as free-wifi
 * notices. Whoever scanned it wanted a network and got this, so the first
 * line has to admit that before anything else is allowed to happen.
 *
 * The call to action goes straight to Google's account chooser rather than to
 * the login screen. That screen would only restate the pitch and offer one
 * button, and a stranger reading this on a hallway floor does not have a
 * spare tap to give it.
 *
 * Nothing on the page reads session state even so — there is no loading
 * branch and no await before first paint, so the punchline still lands on the
 * first frame, which is the entire point on campus 4G. The auth code is only
 * reached by tapping.
 *
 * Someone who already has the app and scans a poster out of curiosity gets
 * the Google chooser too, picks the account they are already signed into, and
 * lands back on their schedule. One tap more than they needed, which is the
 * right way round: the page is built for the stranger, not the regular.
 *
 * The copy decisions are recorded in
 * docs/superpowers/specs/2026-08-25-wifi-poster-landing-design.md. Two that
 * matter if you edit this: the trick is framed as a marketing decision rather
 * than as desperation (an earlier draft read as begging for attention), and
 * nothing is claimed about data handling — schedules go to Supabase and
 * screenshots go to Gemini, so the privacy link carries that weight instead.
 */
export default function WifiPage() {
  // The gaps below are tighter than they look like they want to be, and that
  // is deliberate: at 320x568 — the smallest screen still in circulation — the
  // looser rhythm pushed "ok, show me" 20px below the fold, and a call to
  // action a poster-scanner has to go looking for is a call to action that
  // does not get tapped. Taller screens centre the block in the slack, so they
  // lose nothing by it.
  //
  // Lime because it is the app's colour for "free", which is what the poster
  // promised.
  return (
    <main className="flex min-h-dvh flex-col justify-between gap-6 bg-free p-6 text-night">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6">
        <Face mood="awake" />
        <div>
          <h1 className="text-[clamp(3rem,17vw,5.5rem)] font-medium leading-[0.92] tracking-[-0.04em]">There is no wifi.</h1>
          <p className="mt-2 text-[2rem] font-medium leading-none tracking-[-0.02em]">I lied.</p>
        </div>

        <div className="flex flex-col gap-2 text-base leading-snug min-[360px]:gap-3 min-[360px]:text-lg min-[360px]:leading-snug">
          <p>
            In my defence: a poster that said &ldquo;check out my app&rdquo; would not have worked on you. This did.
          </p>
          <p>You screenshot your class schedule. It reads it for you.</p>
          <p>Then you and your friends can see every hour you&rsquo;re all free at the same time.</p>
          <p className="hidden min-[360px]:block">
            No more sending screenshots to the group chat and doing the math yourself.
          </p>
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-md flex-col gap-3">
        <Button onClick={() => void signInWithGoogle()} className="w-full bg-night text-ink active:bg-surface">
          Okay, show me!
        </Button>

        <p className="text-center text-sm">
          Built by a Vanier student. Completely free. Nothing to buy.
          <br />
          <Link to="/privacy" className="underline underline-offset-4">
            privacy
          </Link>
          {' · '}
          <Link to="/terms" className="underline underline-offset-4">
            terms
          </Link>
        </p>

        <p className="text-center text-sm">Close it if you want. I&rsquo;m just trying to help people out.</p>
      </div>
    </main>
  );
}

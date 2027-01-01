// src/features/tour/Tour.tsx
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Profile } from '@/domain/types';
import type { ProfileRow } from '@/domain/mappers';
import { TIME_ZONE } from '@/domain/zonedTime';
import { cn } from '@/lib/cn';
import type { Pretend } from '@/lib/pretend';
import { forget } from '@/lib/remembered';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { useCourseList } from '@/features/courses/useCourseList';
import Face from '@/components/Face';
import Icon from '@/components/Icon';
import { exampleServer } from './exampleServer';
import { exampleWeek, type ExampleWeek } from './exampleWeek';
import { PARTS, tourSteps, WIDE, type PartId, type Step } from './steps';
import { useSpotlight, type Stop } from './useSpotlight';
import './tour.css';

/** The two cards that are not about a part of the screen. */
export const WELCOME = 'welcome';
export const FINISH = 'finish';

/** The example week, for whoever is watching, as it is at the stop they open on. */
export function prepare(profile: Profile, omnivox: boolean, at: string): { week: ExampleWeek; pretend: Pretend } {
  const viewer: ProfileRow = {
    id: profile.id,
    username: profile.username,
    display_name: profile.displayName,
    avatar_url: profile.avatarUrl,
    invite_code: profile.inviteCode,
    school: profile.school,
    banner: profile.banner,
    shiny_username: profile.shinyUsername,
    pinned: profile.pinned,
  };
  const week = exampleWeek(viewer, Date.now(), TIME_ZONE, omnivox);
  week.loggedIn = !stepAt(week, at)?.beforeLogin;
  return { week, pretend: { now: week.now, answer: exampleServer(week) } };
}

function stepAt(week: ExampleWeek, at: string): Step | undefined {
  return tourSteps(week, window.matchMedia?.(WIDE).matches ?? false).find((s) => s.id === at);
}

/** The page a stop is on. The first and last cards sit over Home. */
export function pathOf(week: ExampleWeek, at: string): string {
  return stepAt(week, at)?.path ?? '/';
}

/** How long reading it all takes: an unhurried pace, and a moment to look at each part. */
function minutesFor(steps: readonly Step[]): number {
  const words = steps.reduce((sum, s) => sum + `${s.title} ${s.body}`.split(/\s+/).length, 0);
  return Math.max(1, Math.round((words / 3.6 + steps.length * 1.5) / 60));
}

interface Props {
  week: ExampleWeek;
  /** Which card to open on. */
  startAt: string;
  /** Just signed up, so their own app is still empty. */
  fresh: boolean;
  /** Where they were going before this. */
  returnTo: string;
  onAt: (at: string) => void;
  /** Loads the app's screens again, to undo whatever a stop had opened. */
  onReset: () => void;
  onEnd: (to: string) => void;
}

type View = 'card' | 'parts' | 'stop';

export default function Tour({ week, startAt, fresh, returnTo, onAt, onReset, onEnd }: Props) {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const wide = useMediaQuery(WIDE);
  const college = useCourseList().courses?.college;
  const steps = useMemo(() => tourSteps(week, wide, college), [week, wide, college]);
  const minutes = useMemo(() => minutesFor(steps), [steps]);

  const [at, setAt] = useState(startAt);
  const [view, setView] = useState<View>('card');
  const dark = useRef<HTMLDivElement>(null);
  const light = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLButtonElement>(null);

  const index = steps.findIndex((s) => s.id === at);
  const step: Step | null = steps[index] ?? null;
  const path = step?.path ?? '/';
  const here = pathname + search === path;

  const go = useCallback(
    (to: string) => {
      const next = steps.find((s) => s.id === to);
      const loggedIn = !next?.beforeLogin;
      if (loggedIn !== week.loggedIn) {
        week.loggedIn = loggedIn;
        forget(['coursework']);
        onReset();
      } else if (step?.press && next?.path === step.path) {
        // Something was opened for this stop. The next one starts from a clean page.
        onReset();
      }
      setView('card');
      setAt(to);
      onAt(to);
    },
    [week, steps, step, onAt, onReset]
  );

  // Wherever the address went, back to the page this stop is about.
  useEffect(() => {
    if (!here) navigate(path, { replace: true });
  }, [here, path, navigate]);

  // Turned sideways, or the window changed size, on a stop only the other layout has.
  useEffect(() => {
    if (index < 0 && at !== WELCOME && at !== FINISH) go(steps[0].id);
  }, [index, at, steps, go]);

  const stop: Stop = { key: at, page: path, here, target: step?.target ?? null, press: step?.press };
  useSpotlight({ stop, wide, dark, light, card, words });

  // The app stays on screen and out of reach.
  useLayoutEffect(() => {
    const root = document.getElementById('root');
    if (!root) return;
    root.inert = true;
    return () => {
      root.inert = false;
    };
  }, []);

  const previous = index > 0 ? steps[index - 1].id : at === FINISH ? steps[steps.length - 1].id : null;
  const following = index >= 0 ? (steps[index + 1]?.id ?? FINISH) : at === WELCOME ? steps[0].id : null;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        setView((now) => (now === 'card' ? 'stop' : 'card'));
      } else if (view === 'card' && event.key === 'ArrowRight' && following) {
        event.preventDefault();
        go(following);
      } else if (view === 'card' && event.key === 'ArrowLeft' && previous) {
        event.preventDefault();
        go(previous);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view, previous, following, go]);

  // A wheel over the dark would scroll the page and take the light with it.
  const layer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = layer.current;
    if (!element) return;
    const hold = (event: WheelEvent) => event.preventDefault();
    element.addEventListener('wheel', hold, { passive: false });
    return () => element.removeEventListener('wheel', hold);
  }, []);

  useEffect(() => {
    main.current?.focus({ preventScroll: true });
  }, [at, view]);

  /** Where leaving early goes: on to what they came for, or back to where they were. */
  const leave = () => onEnd(returnTo);

  return createPortal(
    <div ref={layer} className="tour fixed inset-0 z-[60] touch-none text-base">
      <div ref={dark} aria-hidden className="tour-dark" />
      <div ref={light} aria-hidden className="tour-light" />
      <div
        ref={card}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
        data-at={at}
        className="tour-card fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] mx-auto max-w-md rounded-2xl bg-paper p-5 text-night shadow-menu lg:inset-x-auto lg:bottom-auto lg:left-0 lg:top-0 lg:mx-0 lg:w-[344px]"
      >
        {view === 'stop' ? (
          <Words title="Stop here?" body="The rest is in Settings, whenever you want it.">
            <div className="flex gap-2">
              <Quiet onClick={leave} className="flex-1">
                Stop
              </Quiet>
              <Loud ref={main} onClick={() => setView('card')} className="flex-1">
                Keep going
              </Loud>
            </div>
          </Words>
        ) : view === 'parts' ? (
          <Words title="Where to?">
            <ul className="grid grid-cols-2 gap-2">
              {PARTS.map((part) => (
                <li key={part.id}>
                  <Quiet
                    onClick={() => go(steps.find((s) => s.part === part.id)!.id)}
                    aria-current={part.id === step?.part ? 'step' : undefined}
                    className={cn('w-full', part.id === step?.part && 'ring-2 ring-inset ring-black')}
                  >
                    {part.label}
                  </Quiet>
                </li>
              ))}
            </ul>
            <Plain onClick={() => setView('card')} className="-mb-2 mt-1 w-full">
              Back
            </Plain>
          </Words>
        ) : step ? (
          <>
            <Progress steps={steps} index={index} />
            <div className="-mr-2.5 mt-1.5 flex items-center justify-between">
              <button type="button" onClick={() => setView('parts')} className="flex min-h-touch items-center gap-1.5 text-sm">
                <span className="font-semibold">{PARTS.find((p) => p.id === step.part)?.label}</span>
                <span className="tabular-nums opacity-70">{placeInPart(steps, index)}</span>
                <Icon name="chevron-down" className="h-4 w-4" />
                <span className="sr-only">Go to another part</span>
              </button>
              <span className="flex items-center">
                <span className="rounded-full bg-black/[0.07] px-2.5 py-1 text-xs font-semibold leading-none">Example</span>
                <button
                  type="button"
                  aria-label="Stop the tour"
                  onClick={() => setView('stop')}
                  className="flex h-11 w-11 items-center justify-center rounded-full"
                >
                  <Icon name="x" className="h-5 w-5" />
                </button>
              </span>
            </div>
            <div ref={words}>
              <div key={step.id} aria-live="polite" className="tour-words">
                <h2 id="tour-title" className="text-heading font-medium">
                  {step.title}
                </h2>
                <p id="tour-body" className="pt-1 leading-snug">
                  {withBold(step.body)}
                </p>
              </div>
            </div>
            <div className="mt-4 flex items-center gap-1">
              {previous && (
                <button
                  type="button"
                  aria-label="Back"
                  onClick={() => go(previous)}
                  className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full bg-black/[0.07] active:bg-black/[0.14]"
                >
                  <Icon name="arrow-left" className="h-5 w-5" />
                </button>
              )}
              <Plain onClick={() => go(nextPart(steps, step.part))} className="px-3 text-sm">
                Skip {PARTS.find((p) => p.id === step.part)?.label}
              </Plain>
              <Loud ref={main} onClick={() => following && go(following)} className="ml-auto px-7">
                {following === FINISH ? 'Finish' : 'Next'}
              </Loud>
            </div>
          </>
        ) : at === FINISH ? (
          <Finish fresh={fresh} returnTo={returnTo} main={main} onEnd={onEnd} />
        ) : (
          <Words
            face
            title="Let me show you around"
            body={`Every part of the app, one at a time. It takes about ${minutes} minutes. The friends and classes you’ll see are made up.`}
          >
            <Loud ref={main} onClick={() => go(steps[0].id)} className="w-full">
              Show me
            </Loud>
            <div className="-mb-2 mt-1 flex">
              <Plain onClick={() => setView('parts')} className="flex-1">
                Pick a part
              </Plain>
              <Plain onClick={leave} className="flex-1">
                Not now
              </Plain>
            </div>
          </Words>
        )}
      </div>
    </div>,
    document.body
  );
}

/** The names of things to tap stand out. */
function withBold(body: string): ReactNode[] {
  return body.split('**').map((part, i) => (i % 2 ? <strong key={i} className="font-[700]">{part}</strong> : part));
}

/** "3 of 12", counted inside its own part. */
function placeInPart(steps: readonly Step[], index: number): string {
  const { part } = steps[index];
  const first = steps.findIndex((s) => s.part === part);
  return `${index - first + 1} of ${steps.filter((s) => s.part === part).length}`;
}

function nextPart(steps: readonly Step[], part: PartId): string {
  const following = PARTS[PARTS.findIndex((p) => p.id === part) + 1];
  return steps.find((s) => s.part === following?.id)?.id ?? FINISH;
}

/** A line for each part, filling up. */
function Progress({ steps, index }: { steps: readonly Step[]; index: number }) {
  return (
    <div aria-hidden className="flex gap-1">
      {PARTS.map((part) => {
        const first = steps.findIndex((s) => s.part === part.id);
        const count = steps.filter((s) => s.part === part.id).length;
        const done = Math.max(0, Math.min(count, index - first + 1));
        return (
          <span key={part.id} className="h-1 flex-1 overflow-hidden rounded-full bg-black/[0.12]">
            <span
              className="block h-full rounded-full bg-black transition-[width] duration-300 ease-out motion-reduce:transition-none"
              style={{ width: `${(done / count) * 100}%` }}
            />
          </span>
        );
      })}
    </div>
  );
}

function Finish({
  fresh,
  returnTo,
  main,
  onEnd,
}: {
  fresh: boolean;
  returnTo: string;
  main: React.Ref<HTMLButtonElement>;
  onEnd: (to: string) => void;
}) {
  if (!fresh) {
    return (
      <Words face title="That’s all of it" body="Now back to your own week.">
        <Loud ref={main} onClick={() => onEnd(returnTo)} className="w-full">
          Done
        </Loud>
      </Words>
    );
  }
  if (returnTo !== '/') {
    return (
      <Words face title="That’s all of it" body="Now for the link you came with.">
        <Loud ref={main} onClick={() => onEnd(returnTo)} className="w-full">
          Open it
        </Loud>
      </Words>
    );
  }
  return (
    <Words face title="Now make it yours" body="Your own week is still empty. One screenshot of your schedule fills it in.">
      <Loud ref={main} onClick={() => onEnd('/upload')} className="w-full">
        Add my classes
      </Loud>
      <Plain onClick={() => onEnd('/')} className="-mb-2 mt-1 w-full">
        Later
      </Plain>
    </Words>
  );
}

/** A card with nothing on it but a few words and what to do. */
function Words({ title, body, face = false, children }: { title: string; body?: string; face?: boolean; children: ReactNode }) {
  return (
    <div className="tour-words flex flex-col">
      {face && (
        <span className="mb-5">
          <Face mood="awake" />
        </span>
      )}
      <h2 id="tour-title" className="text-heading font-medium">
        {title}
      </h2>
      {body && (
        <p id="tour-body" className="mt-1 leading-snug">
          {body}
        </p>
      )}
      <div className="mt-4">{children}</div>
    </div>
  );
}

type ButtonProps = React.ComponentProps<'button'>;
const PILL = 'flex min-h-[52px] items-center justify-center rounded-full px-5 font-semibold';

/** The card is white in every theme, so its buttons are not the app's own. */
function Loud({ className, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      {...props}
      className={cn(PILL, 'bg-black text-paper transition-transform active:scale-[0.98] motion-reduce:transform-none', className)}
    />
  );
}

function Quiet({ className, ...props }: ButtonProps) {
  return <button type="button" {...props} className={cn(PILL, 'bg-black/[0.07] active:bg-black/[0.14]', className)} />;
}

function Plain({ className, ...props }: ButtonProps) {
  return <button type="button" {...props} className={cn(PILL, 'opacity-70 active:bg-black/[0.07]', className)} />;
}

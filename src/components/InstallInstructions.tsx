// src/components/InstallInstructions.tsx
import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { defaultInstallPlatform, hidesShare, safariVersion, type InstallPlatform } from '@/domain/platform';
import {
  hasInstallPrompt,
  showInstallPrompt,
  subscribeToInstallPrompt,
} from '@/lib/installPrompt';
import { safariBarTravel } from '@/lib/safariBar';
import Button from './Button';

/** The iOS Share glyph — a box with an arrow leaving the top. */
function ShareGlyph() {
  return (
    <svg viewBox="0 0 24 24" role="presentation" className="inline h-4 w-4 align-text-bottom">
      <path
        d="M12 3.5v10M12 3.5 8.5 7M12 3.5 15.5 7"
        className="stroke-ink"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <path
        d="M6 11H4.75v9.25h14.5V11H18"
        className="stroke-ink"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

/** Three dots: Chrome's menu, and Safari 26's on its side. */
function DotsGlyph({ sideways = false }: { sideways?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      role="presentation"
      className={`inline h-4 w-4 align-text-bottom ${sideways ? 'rotate-90' : ''}`}
    >
      <circle cx="12" cy="5" r="1.9" className="fill-ink" />
      <circle cx="12" cy="12" r="1.9" className="fill-ink" />
      <circle cx="12" cy="19" r="1.9" className="fill-ink" />
    </svg>
  );
}

/** Safari's page menu: three lines. */
function LinesGlyph() {
  return (
    <svg viewBox="0 0 24 24" role="presentation" className="inline h-4 w-4 align-text-bottom">
      <path d="M4 6.5h16M4 12h16M4 17.5h10" className="stroke-ink" strokeWidth="2" strokeLinecap="round" fill="none" />
    </svg>
  );
}

interface Step {
  body: ReactNode;
  detail?: ReactNode;
}

/**
 * Safari 26 took Share out of the bar, unless the student picked a layout that
 * keeps it. Holding the address brings it up in 26 and 27 alike; the menu beside
 * the address has it too, but moved from the right in 26 to the left in 27. "Add
 * to Home Screen" went behind "View More". Null is any other browser, or a computer.
 */
function iphoneSteps(safari: number | null, shareIsHidden: boolean): Step[] {
  const add: Step = { body: <>Tap “Add” in the top right.</> };

  if (safari !== null && safari < 26) {
    return [
      {
        body: (
          <>
            Tap Share <ShareGlyph /> at the bottom of the screen.
          </>
        ),
        detail: 'Can’t see the bar? Scroll up once.',
      },
      { body: <>Scroll down and tap “Add to Home Screen”.</> },
      add,
    ];
  }

  const share: Step =
    safari !== null && shareIsHidden
      ? {
          body: (
            <>
              Hold the address at the bottom of the screen, then tap Share <ShareGlyph />.
            </>
          ),
          detail: (
            <>
              Or tap {safari === 26 ? <DotsGlyph sideways /> : <LinesGlyph />} beside the address, then Share.
            </>
          ),
        }
      : {
          body: (
            <>
              Tap Share <ShareGlyph />.
            </>
          ),
          detail:
            safari === null
              ? 'In Safari, hold the address to find it.'
              : 'Can’t see it? Hold the address, then tap Share.',
        };

  return [
    share,
    { body: <>Tap “View More”, then “Add to Home Screen”.</>, detail: 'No “View More”? Scroll down.' },
    add,
  ];
}

const ANDROID_STEPS: Step[] = [
  {
    body: (
      <>
        Tap the menu <DotsGlyph /> in the top right of Chrome.
      </>
    ),
    detail: 'In Samsung Internet it’s the three lines at the bottom right.',
  },
  { body: <>Tap “Install app” or “Add to Home screen”.</> },
  { body: <>Confirm with “Install” or “Add”.</> },
];

/**
 * Adding the app again, for a new icon. The old copy has to go first on Android,
 * where Chrome's menu says "Open" instead of "Install" while there is one. An
 * iPhone takes a second copy happily, so there it goes once the new one is in.
 */
function stepsFor(platform: InstallPlatform, replacing: boolean, staysIn: boolean, shareIsHidden: boolean): Step[] {
  if (platform === 'android') {
    const first: Step = { body: <>Delete the old one.</>, detail: 'Chrome won’t add a second one.' };
    return replacing ? [first, ...ANDROID_STEPS] : ANDROID_STEPS;
  }
  const last: Step = staysIn
    ? {
        body: <>Open the new one, then delete the old one.</>,
        detail: 'You should still be signed in. Turn notifications back on if you use them.',
      }
    : {
        body: <>Delete the old one.</>,
        detail: 'You’ll sign in once more, and turn notifications back on if you use them.',
      };
  const steps = iphoneSteps(safariVersion(navigator.userAgent), shareIsHidden);
  return replacing ? [...steps, last] : steps;
}

const TABS: { value: InstallPlatform; label: string }[] = [
  { value: 'ios', label: 'iPhone' },
  { value: 'android', label: 'Android' },
];

/**
 * How to put the app on a home screen, on either platform.
 *
 * Both sets of steps are always reachable rather than only the detected one:
 * a student on a borrowed phone, or one whose browser reports something
 * unexpected, can still find their own instructions.
 */
export default function InstallInstructions({ replacing = false, staysIn = false }: { replacing?: boolean; staysIn?: boolean }) {
  const [platform, setPlatform] = useState<InstallPlatform>(() =>
    defaultInstallPlatform(navigator.userAgent)
  );
  const [prompted, setPrompted] = useState(false);
  const [shareIsHidden] = useState(() => hidesShare(safariBarTravel()));

  const canPromptNatively = useSyncExternalStore(
    subscribeToInstallPrompt,
    hasInstallPrompt,
    () => false
  );

  return (
    <div>
      <div
        role="tablist"
        aria-label="Choose your phone"
        className="flex rounded-full bg-raised p-1"
      >
        {TABS.map((tab) => {
          const selected = tab.value === platform;
          return (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setPlatform(tab.value)}
              className={`min-h-touch flex-1 rounded-full text-sm font-semibold transition-colors ${
                selected ? 'bg-ink text-night' : 'text-muted'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Chrome only offers this once the page qualifies as installable, and
          only on the platforms that support it — so it supplements the written
          steps rather than replacing them. */}
      {platform === 'android' && canPromptNatively && (
        <Button
          className="mt-4 w-full"
          onClick={async () => {
            setPrompted(true);
            await showInstallPrompt();
          }}
        >
          Add to home screen
        </Button>
      )}
      {platform === 'android' && prompted && !canPromptNatively && (
        <p className="mt-3 text-sm text-muted">
          If nothing happened, or you tapped cancel, use the steps below.
        </p>
      )}

      <ol className="mt-6 space-y-5">
        {stepsFor(platform, replacing, staysIn, shareIsHidden).map((step, index) => (
          <li key={index} className="flex gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-semibold text-night">
              {index + 1}
            </span>
            <div>
              <p className="text-base text-ink">{step.body}</p>
              {step.detail && (
                <p className="mt-1 text-sm text-muted">{step.detail}</p>
              )}
            </div>
          </li>
        ))}
      </ol>

      {platform === 'ios' && (
        <p className="mt-5 rounded-xl bg-raised px-4 py-3 text-sm text-muted">
          “Add to Home Screen” isn’t there? Open this page in Safari and try again.
        </p>
      )}
    </div>
  );
}

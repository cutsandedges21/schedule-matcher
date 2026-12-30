// src/components/SettingsTabs.tsx
import { useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import MyCodeSheet from '@/features/friends/MyCodeSheet';
import { cn } from '@/lib/cn';
import Icon from './Icon';
import QrIcon from './QrIcon';
import './settingsTabs.css';

/** As tall as a main tab, so the bar does not change height. */
const ITEM = 'flex h-12 items-center justify-center gap-1.5 rounded-full lg:h-11';
/** What stays inside the app looks like a main tab. The two that leave it have a colour. */
const PLAIN = 'text-ink transition-colors lg:text-muted lg:hover:text-ink';
const ICON = 'h-[22px] w-[22px] shrink-0 lg:h-5 lg:w-5';
/** An icon on a phone, where only the coffee has room for its words. */
const WORD = 'sr-only lg:not-sr-only';

/**
 * What the navigation bar holds on the Settings pages. None of the main tabs is
 * the current one there, so apart from Home their room goes to other things.
 *
 * The phone's bar and the desktop header each bring this in, so everything that
 * differs between the two is an `lg:` here. In the header it is as wide as the
 * main tabs it replaces, which keeps both ends of that pill where they were.
 * The background comes from the header: themes.css finds cards by the plain
 * class, so an `lg:bg-surface` would get no light words in Full.
 */
export default function SettingsTabs({ className }: { className?: string }) {
  const list = useRef<HTMLUListElement>(null);

  // Whatever takes over the bar from now on arrives (settingsTabs.css). The main
  // tabs come back into the same bar, so the mark goes there and stays.
  useLayoutEffect(() => {
    list.current?.parentElement?.setAttribute('data-nav-changes', '');
  }, []);

  return (
    <ul
      ref={list}
      className={cn('flex text-[15px] font-semibold lg:w-[581px] lg:gap-1 lg:rounded-full lg:p-1', className)}
    >
      {/* The quarter it has among the main tabs, so the word does not move when
          the bar changes. The next button may start in the empty end of it. */}
      <li className="-mr-[5%] w-1/4 lg:mr-0 lg:w-auto">
        <Link to="/" className={cn(ITEM, PLAIN, 'lg:px-4')}>
          Home
        </Link>
      </li>
      <li className="lg:flex-1">
        <MyCodeButton />
      </li>
      <li className="mr-1 lg:mr-0 lg:flex-1">
        <a
          href="https://www.instagram.com/schedulematcher.app/"
          target="_blank"
          rel="noopener noreferrer"
          title="@schedulematcher.app"
          className={cn(ITEM, 'w-12 bg-pink text-night active:opacity-90 lg:w-full')}
        >
          <Icon name="instagram" className={ICON} />
          <span className={WORD}>Instagram</span>
        </a>
      </li>
      <li className="flex-1">
        <a
          href="https://buymeacoffee.com/schedulematcher"
          target="_blank"
          rel="noopener noreferrer"
          className={cn(ITEM, 'bg-butter text-night active:opacity-90')}
        >
          <Icon name="coffee" className="h-5 w-5 shrink-0" />
          {/* Two lines on the narrowest phones: that keeps the cup and the size of the words. */}
          <span className="max-[360px]:leading-[1.15]">
            Buy me <br className="min-[360px]:hidden" />a coffee
          </span>
        </a>
      </li>
    </ul>
  );
}

/** The second button. The bar only gives it a place, so another can take it by replacing this one above. */
function MyCodeButton() {
  const { profile } = useAuth();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        title="A code friends scan to add you"
        className={cn(ITEM, PLAIN, 'w-12 active:bg-high lg:w-full')}
      >
        <QrIcon className={ICON} />
        <span className={WORD}>My code</span>
      </button>
      {open && profile && (
        <MyCodeSheet
          profile={profile}
          onClose={() => {
            setOpen(false);
            // By name, not "whatever had focus before": Safari does not focus a button it clicks.
            button.current?.focus();
          }}
        />
      )}
    </>
  );
}

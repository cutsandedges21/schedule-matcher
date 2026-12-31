// src/features/theme/ThemePicker.tsx
import type { ReactNode } from 'react';
import Icon from '@/components/Icon';
import { cn } from '@/lib/cn';
import { BACKDROPS, setBackdrop, setTheme, THEMES, useTheme, type Backdrop, type ColourPage, type Theme } from '@/lib/theme';

/** Settings: how the app looks. Everything on the screen follows straight away. */
export default function ThemePicker() {
  const look = useTheme();

  return (
    <section data-tour="theme">
      <h2 className="text-heading font-medium">Theme</h2>
      <div className="mt-3 divide-y divide-line overflow-hidden rounded-2xl bg-surface">
        <fieldset className="grid grid-cols-3 gap-3 px-4 pb-4 pt-5">
          <legend className="sr-only">Theme</legend>
          {THEMES.map((theme) => (
            <Choice
              key={theme.id}
              group="theme"
              name={theme.name}
              on={theme.id === look.theme}
              onPick={() => setTheme(theme.id)}
            >
              {theme.id === 'colour' ? <FourPages backdrop={look.backdrop} /> : <Screen theme={theme.id} />}
            </Choice>
          ))}
        </fieldset>
        {look.theme === 'colour' && (
          <fieldset className="px-4 pb-4 pt-4">
            <legend className="float-left mb-3 w-full text-base font-medium">Background</legend>
            <div className="clear-both grid grid-cols-4 gap-3">
              {BACKDROPS.map((backdrop) => (
                <Choice
                  key={backdrop.id}
                  group="backdrop"
                  name={backdrop.name}
                  on={backdrop.id === look.backdrop}
                  onPick={() => setBackdrop(backdrop.id)}
                >
                  <Screen theme="colour" backdrop={backdrop.id} />
                </Choice>
              ))}
            </div>
          </fieldset>
        )}
      </div>
    </section>
  );
}

function Choice({
  group,
  name,
  on,
  onPick,
  children,
}: {
  group: string;
  name: string;
  on: boolean;
  onPick: () => void;
  children: ReactNode;
}) {
  return (
    <label className="flex cursor-pointer flex-col items-center gap-2.5">
      <input type="radio" name={group} checked={on} onChange={onPick} className="peer sr-only" />
      <span
        className={cn(
          'relative block w-full rounded-[18px] p-1 ring-[3px] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-ink',
          on ? 'ring-ink' : 'ring-transparent',
        )}
      >
        {children}
        {on && (
          <span className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-ink text-night">
            <Icon name="check" className="h-3.5 w-3.5" />
          </span>
        )}
      </span>
      <span className={cn('text-center text-sm leading-tight', on ? 'text-ink' : 'text-muted')}>{name}</span>
    </label>
  );
}

const paint = (colour: string) => ({ backgroundColor: `rgb(var(--${colour}))` });

/**
 * A small screen of the app in one theme: a title, a card and the navigation bar.
 * It has the attributes <html> has, so its colours are the real ones. They are
 * read as variables because a class like `bg-surface` also follows the page it is on.
 */
function Screen({ theme, backdrop, page }: { theme: Theme; backdrop?: Backdrop; page?: ColourPage }) {
  return (
    <span
      aria-hidden
      data-theme={theme}
      data-backdrop={backdrop}
      data-page={page}
      className="flex h-[84px] flex-col gap-1.5 overflow-hidden rounded-[14px] border border-high p-2"
      style={paint('ground')}
    >
      <span className="h-1.5 w-1/2 rounded-full" style={paint('ink')} />
      <span className="flex-1 rounded-md" style={paint('surface')} />
      <span className="flex rounded-full p-[3px]" style={paint('raised')}>
        {/* In Full the accent is black on the page and its colour on a bar. */}
        <span className="h-2 w-2/5 rounded-full" style={paint(backdrop === 'full' ? 'page' : 'accent')} />
      </span>
    </span>
  );
}

const FOUR_PAGES: readonly ColourPage[] = ['home', 'schedule', 'compare', 'spaces'];

/** The colour theme is a different colour on every page, so one screen would not show it. */
function FourPages({ backdrop }: { backdrop: Backdrop }) {
  return (
    <span aria-hidden className="grid h-[84px] grid-cols-2 overflow-hidden rounded-[14px] border border-high">
      {FOUR_PAGES.map((page) => (
        <span
          key={page}
          data-theme="colour"
          data-backdrop={backdrop}
          data-page={page}
          className="flex items-center justify-center"
          style={paint('ground')}
        >
          <span className="h-2 w-1/2 rounded-full" style={paint('accent')} />
        </span>
      ))}
    </span>
  );
}

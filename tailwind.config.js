/** A colour that src/features/theme/themes.css gives a value in each theme. */
const themed = (name) => `rgb(var(--${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      /**
       * Named by job rather than by shade, because a job survives a change of
       * theme. The dark theme is the default and is what the notes describe;
       * the values, and the other themes, are in src/features/theme/themes.css.
       *
       * - `ground` is true black, so on a phone the page runs into the bezel.
       *   `surface` is a card, `raised` a control or a card on a card, `high`
       *   a raised thing being pressed.
       * - `ink`, `muted`, `faint` are text on any of those, all above 4.5:1, and
       *   `body` is for long reading, where pure white on black glares.
       *   `night` is text on a white, lime or pastel fill.
       * - `free` (lime) means free time and nothing else. Never use it for a
       *   button, a badge or decoration: once it means two things, a student
       *   has to read the screen instead of glancing at it. The light theme's
       *   buttons are lime too, because Moss asked for that green.
       * - `coral` is trouble (errors, overdue, delete), `butter` is a warning.
       * - `paper` is white in every theme, for logos drawn for a white page.
       * - The rest are class and avatar colours, from src/domain/color.ts.
       *
       * The `-dim` tints are for notices, with the bright colour as the text.
       */
      colors: {
        ground: themed('ground'),
        surface: themed('surface'),
        raised: themed('raised'),
        high: themed('high'),
        line: themed('line'),
        ink: themed('ink'),
        body: themed('body'),
        muted: themed('muted'),
        faint: themed('faint'),
        night: themed('night'),
        free: { DEFAULT: '#DDF45B', dim: themed('free-dim') },
        coral: { DEFAULT: '#FF8468', dim: themed('coral-dim') },
        butter: { DEFAULT: '#FFD56B', dim: themed('butter-dim') },
        peri: '#ABB5FF',
        mint: '#86E3BE',
        pink: '#FFA3C4',
        azure: '#8FCBFF',
        lilac: '#D2B3FF',
        aqua: '#7FE0E6',
        peach: '#FFB184',
        paper: '#FFFFFF',
      },
      /** The names that need another value as a fill, a word or a line. */
      backgroundColor: {
        ink: { DEFAULT: themed('accent'), press: themed('accent-press') },
        night: themed('night-fill'),
      },
      textColor: {
        free: themed('free-text'),
        coral: themed('coral-text'),
        butter: themed('butter-text'),
        mint: themed('mint-text'),
      },
      borderColor: {
        ink: themed('mark'),
        surface: themed('rule'),
        coral: themed('coral-text'),
        butter: themed('butter-text'),
      },
      ringColor: { ink: themed('mark') },
      outlineColor: { ink: themed('focus') },
      /** Only the strength follows the theme: a light page needs far less. */
      boxShadow: {
        toast: '0 8px 30px rgb(0 0 0 / var(--shade))',
        menu: '0 12px 40px rgb(0 0 0 / calc(var(--shade) + 0.1))',
      },
      fontFamily: {
        sans: ['Gabarito', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      /** Gabarito runs heavy, so the usual names sit a step lighter than Tailwind's. */
      fontWeight: { medium: '450', semibold: '500', bold: '600' },
      fontSize: {
        display: ['4.25rem', { lineHeight: '0.95', letterSpacing: '-0.03em' }],
        title: ['2.5rem', { lineHeight: '1.02', letterSpacing: '-0.025em' }],
        heading: ['1.375rem', { lineHeight: '1.2', letterSpacing: '-0.01em' }],
      },
      /** Rounder than Tailwind's, so a row is nearly a pill and a card is clearly not one. */
      borderRadius: { lg: '14px', xl: '20px', '2xl': '28px', '3xl': '36px' },
      spacing: {
        'safe-b': 'env(safe-area-inset-bottom)',
      },
      minHeight: { touch: '44px' },
      minWidth: { touch: '44px' },
      keyframes: {
        // The indeterminate progress bar: a short segment crossing the track.
        'progress-slide': {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(300%)' },
        },
        // The shared gap on the login picture, drawn across everyone once.
        'line-up': {
          from: { transform: 'scaleX(0)' },
          to: { transform: 'scaleX(1)' },
        },
        // A spinner, only once the wait is long enough to need one.
        late: { from: { opacity: '0' }, to: { opacity: '1' } },
        // The two capsules on Home, once in a while.
        blink: {
          '0%, 94%, 100%': { transform: 'scaleY(1)' },
          '97%': { transform: 'scaleY(0.12)' },
        },
      },
      animation: {
        'progress-slide': 'progress-slide 1.3s ease-in-out infinite',
        'line-up': 'line-up 700ms cubic-bezier(0.2, 0.9, 0.3, 1) 350ms both',
        late: 'late 200ms ease-out 500ms both',
        blink: 'blink 5.5s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      /**
       * One dark theme, named by job rather than by shade.
       *
       * - `ground` is true black, so on a phone the page runs into the bezel.
       *   `surface` is a card, `raised` a control or a card on a card, `high`
       *   a raised thing being pressed.
       * - `ink`, `muted`, `faint` are text on any of those, all above 4.5:1.
       *   `night` is text on a white, lime or pastel fill.
       * - `free` (lime) means free time and nothing else. Never use it for a
       *   button, a badge or decoration: once it means two things, a student
       *   has to read the screen instead of glancing at it.
       * - `coral` is trouble (errors, overdue, delete), `butter` is a warning.
       * - The rest are class and avatar colours, from src/domain/color.ts.
       *
       * The `-dim` tints are for notices, with the bright colour as the text.
       */
      colors: {
        ground: '#000000',
        surface: '#18181B',
        raised: '#28282D',
        high: '#3D3D45',
        line: '#303037',
        ink: '#FFFFFF',
        // Long reading, where pure white on black glares.
        body: '#D6D6DC',
        muted: '#B4B4BE',
        faint: '#9292A0',
        night: '#0B0B0C',
        free: { DEFAULT: '#DDF45B', dim: '#343C14' },
        coral: { DEFAULT: '#FF8468', dim: '#3B1D16' },
        butter: { DEFAULT: '#FFD56B', dim: '#33290D' },
        peri: '#ABB5FF',
        mint: '#86E3BE',
        pink: '#FFA3C4',
        azure: '#8FCBFF',
        lilac: '#D2B3FF',
        aqua: '#7FE0E6',
        peach: '#FFB184',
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
        // The two capsules on Home, once in a while.
        blink: {
          '0%, 94%, 100%': { transform: 'scaleY(1)' },
          '97%': { transform: 'scaleY(0.12)' },
        },
      },
      animation: {
        'progress-slide': 'progress-slide 1.3s ease-in-out infinite',
        'line-up': 'line-up 700ms cubic-bezier(0.2, 0.9, 0.3, 1) 350ms both',
        blink: 'blink 5.5s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};

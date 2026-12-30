// src/components/QrIcon.tsx

/** Drawn like the ones in Icon.tsx: three finders and a few loose modules. */
export default function QrIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      focusable="false"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM21 14v.01M21 21v-3M17 21h.01" />
    </svg>
  );
}

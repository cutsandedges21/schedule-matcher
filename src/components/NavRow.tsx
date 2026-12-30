// src/components/NavRow.tsx
import { Link } from 'react-router-dom';

/**
 * One row in a grouped list: a label, a trailing chevron, and a whole-row tap
 * target.
 *
 * `reload` loads the page from scratch, for the rare one that depends on what
 * the browser reads at load.
 */
export default function NavRow({
  to,
  reload = false,
  label,
  description,
}: {
  to: string;
  reload?: boolean;
  label: string;
  description?: string;
}) {
  return (
    <Link
      to={to}
      reloadDocument={reload}
      className="flex min-h-[60px] items-center justify-between gap-3 px-5 py-3 text-left active:bg-raised"
    >
      <span className="flex flex-col">
        <span className="text-base">{label}</span>
        {description && <span className="text-sm text-muted">{description}</span>}
      </span>
      <span aria-hidden className="shrink-0 text-xl leading-none text-faint">
        ›
      </span>
    </Link>
  );
}

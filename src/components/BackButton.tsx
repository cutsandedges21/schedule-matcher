import { useNavigate } from 'react-router-dom';
import Icon from './Icon';

/**
 * Always goes to the fixed parent route, never `navigate(-1)`. Browser
 * history depends on how the student got here — a few taps in, or straight
 * from a shared link — and back has to land in the same place either way, so
 * it is keyed to the page's logical parent instead of the tab's history.
 */
export default function BackButton({ to }: { to: string }) {
  const navigate = useNavigate();

  return (
    <button
      type="button"
      onClick={() => navigate(to)}
      aria-label="Go back"
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface text-ink active:bg-raised"
    >
      <Icon name="arrow-left" className="h-5 w-5" />
    </button>
  );
}

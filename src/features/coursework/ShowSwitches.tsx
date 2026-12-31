// src/features/coursework/ShowSwitches.tsx
import { CATEGORIES, type Category } from '@/domain/coursework';
import Icon from '@/components/Icon';

/** What the page shows, one small pill each. They stand above everything they change. */
export default function ShowSwitches({ hidden, onShow }: { hidden: readonly Category[]; onShow: (what: Category, on: boolean) => void }) {
  return (
    <div role="group" aria-label="What to show" className="flex flex-wrap gap-x-2">
      {CATEGORIES.map(({ id, label }) => {
        const on = !hidden.includes(id);
        return (
          // A small pill inside a full thumb of height.
          <button key={id} type="button" aria-pressed={on} onClick={() => onShow(id, !on)} className="flex min-h-touch items-center">
            <span
              className={`flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-sm font-medium transition-colors ${
                on ? 'bg-ink text-night' : 'bg-raised text-ink'
              }`}
            >
              <Icon name={on ? 'check' : 'plus'} className="h-3.5 w-3.5" />
              {label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

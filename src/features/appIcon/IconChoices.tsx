// src/features/appIcon/IconChoices.tsx
import { APP_ICONS } from '@/domain/appIcons';
import { setAppIcon, useAppIcon } from '@/lib/appIcon';
import Icon from '@/components/Icon';

/** Three icons to tap. The logo and the browser tab follow straight away. */
export default function IconChoices({ className }: { className?: string }) {
  const current = useAppIcon();

  return (
    <fieldset className={`grid grid-cols-3 gap-1 ${className ?? ''}`}>
      <legend className="sr-only">App icon</legend>
      {APP_ICONS.map((icon) => {
        const on = icon.id === current.id;
        return (
          <label key={icon.id} className="flex cursor-pointer flex-col items-center gap-2.5">
            <input
              type="radio"
              name="app-icon"
              checked={on}
              onChange={() => setAppIcon(icon.id)}
              className="peer sr-only"
            />
            <span
              className={`relative rounded-[24px] p-1 ring-[3px] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-ink ${on ? 'ring-ink' : 'ring-transparent'}`}
            >
              <img src={icon.svg} alt="" className="h-[72px] w-[72px] rounded-[19px] ring-1 ring-line" />
              {on && (
                <span className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-ink text-night">
                  <Icon name="check" className="h-3.5 w-3.5" />
                </span>
              )}
            </span>
            <span className={`text-center text-sm leading-tight ${on ? 'text-ink' : 'text-muted'}`}>{icon.name}</span>
          </label>
        );
      })}
    </fieldset>
  );
}

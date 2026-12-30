// src/features/appIcon/IconPicker.tsx
import { APP_ICONS, appIconPath } from '@/domain/appIcons';
import { detectInstallPlatform } from '@/domain/platform';
import { setAppIcon, useAppIcon } from '@/lib/appIcon';
import { isStandalone } from '@/lib/installPrompt';
import Icon from '@/components/Icon';
import NavRow from '@/components/NavRow';

/** Three icons to tap. The logo and the browser tab follow straight away. */
export default function IconPicker() {
  const current = useAppIcon();

  return (
    <section>
      <h2 className="text-heading font-medium">App icon</h2>
      <div className="mt-3 divide-y divide-line overflow-hidden rounded-2xl bg-surface">
        <fieldset className="grid grid-cols-3 gap-1 px-3 pb-4 pt-5">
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
                  <img src={icon.svg} alt="" className="h-[72px] w-[72px] rounded-[19px]" />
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
        {/* Only phones have a home screen. A real page load in a browser, so the
            links are already right when the phone reads them; the installed app
            cannot add itself, so there it is an ordinary screen. */}
        {detectInstallPlatform(navigator.userAgent) && (
          <NavRow
            to={appIconPath(current.id)}
            reload={!isStandalone()}
            label="Put it on your home screen"
            description="Phones need you to add the app again"
          />
        )}
      </div>
    </section>
  );
}

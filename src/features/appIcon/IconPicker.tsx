// src/features/appIcon/IconPicker.tsx
import { appIconPath } from '@/domain/appIcons';
import { detectInstallPlatform } from '@/domain/platform';
import { useAppIcon } from '@/lib/appIcon';
import { isStandalone } from '@/lib/installPrompt';
import NavRow from '@/components/NavRow';
import IconChoices from './IconChoices';

/** The icons in Settings, and the way to put one on a home screen. */
export default function IconPicker() {
  const current = useAppIcon();

  return (
    <section data-tour="app-icon">
      <h2 className="text-heading font-medium">App icon</h2>
      <div className="mt-3 divide-y divide-line overflow-hidden rounded-2xl bg-surface">
        <IconChoices className="px-3 pb-4 pt-5" />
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

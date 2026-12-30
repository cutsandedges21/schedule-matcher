// src/features/appIcon/IconPage.tsx
import { useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { appIconById, appIconPath, type AppIconId } from '@/domain/appIcons';
import { detectInstallPlatform } from '@/domain/platform';
import { copyToClipboard } from '@/lib/clipboard';
import { isStandalone } from '@/lib/installPrompt';
import { newCopyStaysIn, useSignInCode, withCode } from '@/lib/staySignedIn';
import BackButton from '@/components/BackButton';
import Button, { buttonClassName } from '@/components/Button';
import InstallInstructions from '@/components/InstallInstructions';
import { PageHeader } from '@/components/Layout';

/**
 * Puts one of the three icons on a home screen. Public, because on an iPhone it
 * opens in Safari, which is not signed in just because the app is. The address
 * has already picked the icon by the time this renders: see startAppIcon().
 */
export default function IconPage() {
  const icon = appIconById(useParams().id);
  if (!icon) return <Navigate to="/" replace />;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))]">
      <BackButton to="/settings" />
      <img src={icon.svg} alt={`The ${icon.name} icon`} className="h-28 w-28 rounded-[30px] ring-1 ring-line" />
      <PageHeader
        title="Put it on your home screen"
        subtitle="Your phone picks the icon when you add the app, so add it again."
      />
      {isStandalone() ? <LeaveTheApp id={icon.id} /> : <InstallInstructions replacing staysIn={newCopyStaysIn()} />}
    </main>
  );
}

/** The installed app has no Share button, so first get to a browser. */
function LeaveTheApp({ id }: { id: AppIconId }) {
  const [copied, setCopied] = useState(false);
  const url = window.location.origin + appIconPath(id);
  const iphone = detectInstallPlatform(navigator.userAgent) !== 'android';
  // Only in the button's address. The one to copy or read out could end up with anyone.
  const code = useSignInCode(iphone);

  return (
    <>
      {/* Undocumented, but the one way out of a home-screen app that iOS 17 and
          later honour. The address underneath is for when it stops working. */}
      {iphone && (
        <a href={`x-safari-${withCode(url, code)}`} className={buttonClassName('primary')}>
          Open Safari
        </a>
      )}
      <div className="flex flex-col gap-4">
        <p className="text-base">
          {iphone ? 'Nothing happened? Open ' : 'Open '}
          <span className="break-words font-semibold">{url.replace(/^https?:\/\//, '')}</span>
          {iphone ? ' in Safari yourself.' : ' in Chrome. The steps are there.'}
        </p>
        <Button
          variant={iphone ? 'secondary' : 'primary'}
          onClick={() => void copyToClipboard(url).then(() => setCopied(true), () => {})}
        >
          {copied ? 'Link copied' : 'Copy the link'}
        </Button>
      </div>
    </>
  );
}

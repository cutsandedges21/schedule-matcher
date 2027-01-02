import { Navigate, useLocation } from 'react-router-dom';
import { lazy, useCallback, useEffect, useState, type ReactNode } from 'react';
import { useAuth } from './AuthProvider';
import { consumeRedirect, rememberRedirect } from './redirect';
import { asksWho } from '@/lib/staySignedIn';
import StillInPage from './StillInPage';
import Spinner from '@/components/Spinner';
import ErrorPage from '@/components/ErrorPage';
import { buttonClassName } from '@/components/Button';
import { hasAccepted } from '@/features/legal/acceptance';
import { orNewVersion } from '@/lib/newVersion';
import CollegePage from '@/features/school/CollegePage';
import { needsCollege } from '@/features/school/collegeAsk';

/** Two long documents, which nearly nobody needs when they open the app. */
const AcceptDocuments = lazy(orNewVersion(() => import('@/features/legal/AcceptDocuments')));

/**
 * `guests`: the page also opens signed out, and draws its own way in. An invite
 * says who or what it is for before it asks anyone to sign in.
 */
export default function RequireAuth({ guests = false, children }: { guests?: boolean; children: ReactNode }) {
  const { session, profile, profileError, loading, refreshProfile } = useAuth();
  const location = useLocation();
  const here = location.pathname + location.search;
  const [, checkAgain] = useState(0);
  const goOn = useCallback(() => checkAgain((n) => n + 1), []);

  // Once we're fully authenticated and profiled, any pending redirect has
  // already done its job (it steered the OAuth redirectTo, or onboarding
  // consumed it) — clear it so it can't leak into a later, unrelated login.
  useEffect(() => {
    if (session && profile && !profileError) consumeRedirect();
  }, [session, profile, profileError]);

  if (loading) return <Spinner label="Loading" />;

  if (!session) {
    rememberRedirect(here);
    return guests ? <>{children}</> : <Navigate to="/login" replace />;
  }

  if (profileError) {
    return (
      <ErrorPage
        title="Couldn't load your profile"
        body="Check your connection and try again."
        extraAction={
          <button
            type="button"
            onClick={() => void refreshProfile()}
            className={buttonClassName('secondary')}
          >
            Try again
          </button>
        }
      />
    );
  }

  if (asksWho()) {
    return <StillInPage session={session} profile={profile} onDone={goOn} />;
  }

  if (!profile && location.pathname !== '/onboarding') {
    rememberRedirect(here);
    return <Navigate to="/onboarding" replace />;
  }

  // These two stand in for the screen rather than redirect, so an invite link still opens after them.
  // A new account reads the documents as the first step of onboarding.
  if (profile && !hasAccepted(session.user.id)) return <AcceptDocuments older onDone={goOn} />;

  if (profile && needsCollege(profile)) {
    return <CollegePage profile={profile} onNotListed={goOn} />;
  }

  return <>{children}</>;
}

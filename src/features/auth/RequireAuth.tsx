import { Navigate, useLocation } from 'react-router-dom';
import { useEffect, useState, type ReactNode } from 'react';
import { useAuth } from './AuthProvider';
import { consumeRedirect, rememberRedirect } from './redirect';
import { asksWho } from '@/lib/staySignedIn';
import StillInPage from './StillInPage';
import Spinner from '@/components/Spinner';
import ErrorPage from '@/components/ErrorPage';
import { buttonClassName } from '@/components/Button';
import CollegePage from '@/features/school/CollegePage';
import { needsCollege } from '@/features/school/collegeAsk';

export default function RequireAuth({ children }: { children: ReactNode }) {
  const { session, profile, profileError, loading, refreshProfile } = useAuth();
  const location = useLocation();
  const here = location.pathname + location.search;
  const [, checkAgain] = useState(0);

  // Once we're fully authenticated and profiled, any pending redirect has
  // already done its job (it steered the OAuth redirectTo, or onboarding
  // consumed it) — clear it so it can't leak into a later, unrelated login.
  useEffect(() => {
    if (session && profile && !profileError) consumeRedirect();
  }, [session, profile, profileError]);

  if (loading) return <Spinner label="Loading" />;

  if (!session) {
    rememberRedirect(here);
    return <Navigate to="/login" replace />;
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
    return <StillInPage session={session} profile={profile} onDone={() => checkAgain((n) => n + 1)} />;
  }

  if (!profile && location.pathname !== '/onboarding') {
    rememberRedirect(here);
    return <Navigate to="/onboarding" replace />;
  }

  // In place of the screen rather than a redirect, so an invite link still opens after it.
  if (profile && needsCollege(profile)) {
    return <CollegePage profile={profile} onNotListed={() => checkAgain((n) => n + 1)} />;
  }

  return <>{children}</>;
}

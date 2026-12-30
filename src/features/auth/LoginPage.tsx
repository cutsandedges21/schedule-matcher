import { Link, Navigate } from 'react-router-dom';
import { useAuth } from './AuthProvider';
import { consumeRedirect } from './redirect';
import { signInWithGoogle } from './signIn';
import Button from '@/components/Button';
import Mark from '@/components/Mark';
import OverlapArt from './OverlapArt';

export default function LoginPage() {
  const { session, loading } = useAuth();
  if (!loading && session) return <Navigate to={consumeRedirect()} replace />;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))]">
      <p className="flex items-center gap-2 text-lg font-medium">
        <Mark className="h-8 w-8" />
        Schedule Matcher
      </p>

      {/* Takes whatever height is left, so the button is on screen on the
          shortest phone and the picture is never cramped on a tall one. */}
      <div className="relative max-h-[440px] min-h-[180px] flex-1">
        <OverlapArt />
      </div>

      <div>
        <h1 className="text-[2.75rem] font-medium leading-none tracking-[-0.03em]">See when your friends are free</h1>
        <p className="mt-3 text-lg text-muted">Upload your schedule once. Stop texting screenshots.</p>
      </div>

      <div>
        <Button onClick={() => void signInWithGoogle()} className="w-full">
          Continue with Google
        </Button>
        <p className="mt-2 flex justify-center gap-2 text-sm text-muted">
          <Link to="/privacy" className="flex min-h-touch items-center px-2">
            Privacy
          </Link>
          <Link to="/terms" className="flex min-h-touch items-center px-2">
            Terms
          </Link>
        </p>
      </div>
    </main>
  );
}

// src/features/auth/GoogleSignIn.tsx
import { Link } from 'react-router-dom';
import Button from '@/components/Button';
import { signInWithGoogle } from './signIn';

/** The one way in, on the login screen and under an invite. Google sends them back to the page RequireAuth remembered. */
export default function GoogleSignIn() {
  return (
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
  );
}

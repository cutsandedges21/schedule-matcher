// src/features/auth/useUsernameCheck.ts
import { useEffect, useState } from 'react';
import { usernameSchema } from '@/domain/schema';
import { supabase } from '@/lib/supabase';

/** Long enough that typing a name does not ask once per letter. */
export const CHECK_AFTER_MS = 400;

/**
 * Whether somebody already has this username, asked once the typing stops.
 * Null while that is not known: still typing, not a name yet, or no answer.
 * Saving asks again and has the last word.
 */
export function useUsernameCheck(typed: string, userId: string | undefined): 'free' | 'taken' | null {
  const parsed = usernameSchema.safeParse(typed.trim().toLowerCase());
  const username = parsed.success ? parsed.data : null;
  const [answer, setAnswer] = useState<{ username: string; is: 'free' | 'taken' } | null>(null);

  useEffect(() => {
    if (!username) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const { data, error } = await supabase.from('profiles').select('id').eq('username', username).maybeSingle();
      // Their own row is there when an earlier try did save.
      if (!cancelled && !error) setAnswer({ username, is: data && data.id !== userId ? 'taken' : 'free' });
    }, CHECK_AFTER_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [username, userId]);

  return answer !== null && answer.username === username ? answer.is : null;
}

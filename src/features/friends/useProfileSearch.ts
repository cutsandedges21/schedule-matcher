// src/features/friends/useProfileSearch.ts
import { useEffect, useState } from 'react';
import type { Profile } from '@/domain/types';
import { searchProfiles } from './useFriends';

const DEBOUNCE_MS = 300;

/** People matching what is typed, searched once the typing pauses. */
export function useProfileSearch(query: string, excludeId: string) {
  const [answer, setAnswer] = useState<{ query: string; people: Profile[]; error: string | null }>({
    query: '',
    people: [],
    error: null,
  });

  useEffect(() => {
    // Stale-response guard: on cellular, requests for "ale" and "alexis"
    // routinely return out of order. An answer to an earlier query is dropped
    // — otherwise the list can show results for one name while the field reads
    // another, and the student picks the wrong person.
    let stale = false;
    const timer = setTimeout(() => {
      searchProfiles(query, excludeId)
        .then((people) => {
          if (!stale) setAnswer({ query, people, error: null });
        })
        .catch((caught: unknown) => {
          if (stale) return;
          setAnswer({ query, people: [], error: caught instanceof Error ? caught.message : 'Could not search right now.' });
        });
    }, DEBOUNCE_MS);

    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [query, excludeId]);

  const answered = answer.query === query;
  return {
    people: query.trim() === '' ? [] : answer.people,
    error: answered ? answer.error : null,
    /** The search ran for exactly what is typed, and found nobody. */
    nobody: answered && query.trim().length >= 2 && !answer.error && answer.people.length === 0,
  };
}

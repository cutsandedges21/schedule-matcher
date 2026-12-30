// src/lib/useAsyncData.ts
import { useCallback, useEffect, useRef, useState, type DependencyList } from 'react';
import { askedNow, recall, remember, type RememberedKey } from './remembered';
import { messageOf } from './supabaseErrors';

export interface AsyncData<T> {
  data: T | undefined;
  /** True while there is nothing to show yet. Not while something remembered is being checked. */
  loading: boolean;
  error: string | null;
  /** Re-runs the loader. Resolves once the new data (or error) is in state. */
  reload: () => Promise<void>;
  /**
   * Replace the data locally — for an optimistic update, or to apply a row the
   * server just returned without a second round trip.
   */
  setData: (update: T | ((current: T | undefined) => T)) => void;
}

/**
 * The load / error / reload shape every data hook in features/ repeats,
 * written once.
 *
 * A response that arrives after a newer request was fired is dropped, so a
 * slow first load cannot overwrite a fast reload (the same stale-response
 * guard FriendSearch uses). `reload` keeps the existing data on screen while it
 * runs — `loading` is only true for the first load — so refreshing after an
 * action does not flash a spinner over the page the student is looking at.
 *
 * With a `key`, the answer is remembered, and the next screen to ask for it
 * starts with that answer and refreshes it quietly. Leave the key out where an
 * old answer would do harm, such as a form that is filled in only once.
 */
export function useAsyncData<T>(
  load: () => Promise<T>,
  deps: DependencyList,
  fallbackMessage = 'Something went wrong. Check your connection and try again.',
  key?: RememberedKey
): AsyncData<T> {
  const [data, setDataState] = useState<T | undefined>(() => recall<T>(key));
  const [loading, setLoading] = useState(data === undefined);
  const [error, setError] = useState<string | null>(null);
  const sequence = useRef(0);
  /** The number of the quiet check in flight, if any. */
  const checking = useRef(0);
  const keyRef = useRef(key);
  keyRef.current = key;

  // Another month, another friend: in the same render, so the last one is never
  // drawn under the new one's name when the new one is already known.
  const [shownKey, setShownKey] = useState(key);
  if (key !== shownKey) {
    const known = recall<T>(key);
    setShownKey(key);
    setLoading(known === undefined);
    if (known !== undefined) {
      setDataState(known);
      setError(null);
    }
  }

  const loadRef = useRef(load);
  loadRef.current = load;

  const run = useCallback(async () => {
    const mine = ++sequence.current;
    const asked = askedNow();
    const askedKey = keyRef.current;
    try {
      const result = await loadRef.current();
      if (sequence.current !== mine) return;
      remember(askedKey, result, asked);
      setDataState(result);
      setError(null);
    } catch (caught) {
      if (sequence.current !== mine) return;
      setError(messageOf(caught, fallbackMessage));
    } finally {
      if (sequence.current === mine) setLoading(false);
    }
    // `deps` is the caller's: they decide when the loader means something new.
  }, deps);

  useEffect(() => {
    const known = recall(keyRef.current) !== undefined;
    setLoading(!known);
    void run();
    checking.current = known ? sequence.current : 0;
    return () => {
      // Invalidate in-flight work from the previous deps.
      sequence.current += 1;
    };
  }, [run]);

  const setData = useCallback((update: T | ((current: T | undefined) => T)) => {
    // The check was asked before this change, so its answer would undo it.
    if (checking.current === sequence.current) sequence.current += 1;
    setDataState((current) => {
      const next = typeof update === 'function' ? (update as (c: T | undefined) => T)(current) : update;
      remember(keyRef.current, next);
      return next;
    });
  }, []);

  return { data, loading, error, reload: run, setData };
}

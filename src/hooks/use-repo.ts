'use client';

import { useCallback, useEffect, useState } from 'react';
import { subscribe } from '@/lib/data/repo';

/**
 * Reads from the repository and re-runs whenever local data changes.
 *
 * Deliberately not a full query cache: every read hits IndexedDB, which is
 * fast, always available, and already the source of truth. That keeps the
 * mental model to one line — mutate, then `notifyChange()`.
 */
export function useRepo<T>(
  read: () => Promise<T>,
  deps: readonly unknown[] = [],
): { data: T | null; loading: boolean; error: Error | null; reload: () => void } {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [nonce, setNonce] = useState(0);

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  // `read` is intentionally not a dependency: callers pass inline closures, and
  // the explicit `deps` array is what identifies the query.
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const result = await read();
        if (!cancelled) {
          setData(result);
          setError(null);
        }
      } catch (caught) {
        if (!cancelled) setError(caught instanceof Error ? caught : new Error(String(caught)));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce, ...deps]);

  useEffect(() => subscribe(reload), [reload]);

  return { data, loading, error, reload };
}

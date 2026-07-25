'use client';

import { useSyncExternalStore } from 'react';

/**
 * Bridges to browser state that lives outside React: the clock and the network.
 *
 * `useSyncExternalStore` rather than `useState` + `useEffect` on purpose. Both
 * of these are external systems, and reading them through a subscription keeps
 * render pure — no `Date.now()` during render, no `setState` in an effect body,
 * and correct behaviour under concurrent rendering.
 */

/* -------------------------------------------------------------------------- */
/* Clock                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Coarse clock. Snapshots are floored to `granularityMs` so repeated reads
 * within one render pass return an identical value — `getSnapshot` must be
 * stable or React will loop.
 */
function createClock(granularityMs: number) {
  let listeners: (() => void)[] = [];
  let timer: ReturnType<typeof setInterval> | null = null;
  let snapshot = Math.floor(Date.now() / granularityMs);

  const tick = () => {
    const next = Math.floor(Date.now() / granularityMs);
    if (next === snapshot) return;
    snapshot = next;
    for (const listener of listeners) listener();
  };

  return {
    subscribe(listener: () => void) {
      listeners.push(listener);
      if (!timer) {
        // Sample at half the granularity so a boundary is never missed.
        timer = setInterval(tick, Math.max(250, granularityMs / 2));
      }
      return () => {
        listeners = listeners.filter((l) => l !== listener);
        if (listeners.length === 0 && timer) {
          clearInterval(timer);
          timer = null;
        }
      };
    },
    getSnapshot() {
      return snapshot;
    },
  };
}

const CLOCKS = new Map<number, ReturnType<typeof createClock>>();

function clockFor(granularityMs: number) {
  const existing = CLOCKS.get(granularityMs);
  if (existing) return existing;
  const clock = createClock(granularityMs);
  CLOCKS.set(granularityMs, clock);
  return clock;
}

/**
 * Current time in milliseconds, refreshed at `granularityMs`.
 *
 * Returns 0 during server rendering so no time-dependent markup is produced
 * before hydration — callers treat 0 as "unknown yet".
 */
export function useNow(granularityMs = 1000): number {
  const clock = clockFor(granularityMs);
  const snapshot = useSyncExternalStore(
    clock.subscribe,
    clock.getSnapshot,
    () => 0,
  );
  return snapshot * granularityMs;
}

/* -------------------------------------------------------------------------- */
/* Network                                                                    */
/* -------------------------------------------------------------------------- */

function subscribeOnline(listener: () => void) {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}

/** Live `navigator.onLine`. Optimistically `true` on the server. */
export function useOnlineStatus(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

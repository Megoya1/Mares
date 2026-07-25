'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { usePathname } from 'next/navigation';
import { bootstrapLocal, refreshFromServer } from '@/lib/data/repo';
import { getSyncSnapshot, startSyncEngine, syncNow, watchSync, type SyncSnapshot } from '@/lib/offline/sync';
import { retryFailed } from '@/lib/offline/outbox';
import { useToast } from '@/components/ui/toast';
import { useOnlineStatus } from '@/hooks/use-external';

interface OfflineContextValue {
  online: boolean;
  ready: boolean;
  sync: SyncSnapshot;
  /** True when a new service worker is waiting to take over. */
  updateReady: boolean;
  applyUpdate: () => void;
  syncNow: () => Promise<void>;
  retry: () => Promise<void>;
}

const OfflineContext = createContext<OfflineContextValue | null>(null);

export function OfflineProvider({ children }: { children: ReactNode }) {
  const { toast } = useToast();
  const pathname = usePathname();
  // Network state is read from the browser rather than mirrored into React.
  const online = useOnlineStatus();
  const [ready, setReady] = useState(false);
  const [sync, setSync] = useState<SyncSnapshot>(getSyncSnapshot);
  const [updateReady, setUpdateReady] = useState(false);
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  /* ---------------------------------------------------------------- boot --- */
  useEffect(() => {
    let cancelled = false;

    (async () => {
      await bootstrapLocal();
      if (cancelled) return;
      setReady(true);
      // Fire and forget: a failed refresh leaves the cached board on screen.
      void refreshFromServer();
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  /*
   * Connectivity side effects. The `online` flag itself comes from the store
   * above; these listeners only fire the things a transition should *do*.
   */
  useEffect(() => {
    const goOnline = () => {
      toast({
        tone: 'success',
        title: 'عاد الاتصال',
        body: 'تتم مزامنة ما أنجزته أثناء انقطاع الشبكة.',
      });
      void syncNow();
      void refreshFromServer();
    };

    const goOffline = () => {
      toast({
        tone: 'offline',
        title: 'أنت غير متصل',
        body: 'يمكنك متابعة العمل — كل شيء يُحفظ على جهازك ويُرسل تلقائيًا.',
        duration: 6000,
      });
    };

    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, [toast]);

  /* ------------------------------------------------------- sync engine ---- */
  useEffect(() => {
    const unwatch = watchSync(setSync);
    const stop = startSyncEngine();
    return () => {
      unwatch();
      stop();
    };
  }, []);

  /* ---------------------------------------------- service worker ---------- */
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    // A dev-mode SW caches half-built chunks and produces confusing failures.
    if (process.env.NODE_ENV !== 'production') return;

    const onUpdateFound = (reg: ServiceWorkerRegistration) => {
      const installing = reg.installing;
      if (!installing) return;
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed' && navigator.serviceWorker.controller) {
          setWaiting(reg.waiting ?? installing);
          setUpdateReady(true);
        }
      });
    };

    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        if (reg.waiting && navigator.serviceWorker.controller) {
          setWaiting(reg.waiting);
          setUpdateReady(true);
        }
        reg.addEventListener('updatefound', () => onUpdateFound(reg));
      })
      .catch((error) => {
        console.warn('[design-os] service worker registration failed', error);
      });

    // Take the new worker's control without a manual reload loop.
    const onControllerChange = () => window.location.reload();
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    };
  }, []);

  /*
   * Route-document warming.
   *
   * A client-side App Router navigation fetches an RSC payload, not HTML, so a
   * route reached via <Link> has no document in the cache — and a hard reload of
   * it while offline would fall through to the offline page. Reporting each
   * visited route lets the service worker fetch its document once, in the
   * background, so the URL survives a cold offline launch.
   */
  useEffect(() => {
    if (!online || !pathname) return;
    if (!('serviceWorker' in navigator)) return;

    const timer = setTimeout(() => {
      navigator.serviceWorker.ready
        .then((registration) => {
          registration.active?.postMessage({ type: 'CACHE_PAGES', urls: [pathname] });
        })
        .catch(() => {
          /* no active worker (dev mode) — nothing to warm */
        });
    }, 1200);

    return () => clearTimeout(timer);
  }, [pathname, online]);

  const applyUpdate = useCallback(() => {
    waiting?.postMessage({ type: 'SKIP_WAITING' });
    setUpdateReady(false);
  }, [waiting]);

  const retry = useCallback(async () => {
    const count = await retryFailed();
    await syncNow();
    toast({
      tone: count > 0 ? 'info' : 'success',
      title: count > 0 ? 'أُعيدت المحاولة' : 'لا يوجد ما يُعاد إرساله',
      body: count > 0 ? `${count} عنصر في قائمة الإرسال.` : undefined,
    });
  }, [toast]);

  const value = useMemo<OfflineContextValue>(
    () => ({
      online,
      ready,
      sync,
      updateReady,
      applyUpdate,
      syncNow: async () => {
        await syncNow();
      },
      retry,
    }),
    [online, ready, sync, updateReady, applyUpdate, retry],
  );

  return <OfflineContext.Provider value={value}>{children}</OfflineContext.Provider>;
}

export function useOffline(): OfflineContextValue {
  const context = useContext(OfflineContext);
  if (!context) throw new Error('useOffline must be used inside <OfflineProvider>');
  return context;
}

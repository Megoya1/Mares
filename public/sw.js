/*
 * ============================================================================
 * DESIGN OS — SERVICE WORKER
 * ----------------------------------------------------------------------------
 * Offline-first, hand-written (no build step, so it ships identically in the
 * standalone and static-export builds).
 *
 * Strategy map
 *   navigations            → network-first, cache fallback, then /offline
 *   /_next/static/*        → cache-first (content-hashed, immutable)
 *   /fonts, /icons         → cache-first
 *   Supabase Storage media → stale-while-revalidate, LRU-trimmed
 *   Supabase REST / auth   → network-only (never cache a token or a query)
 *   /api/*                 → network-only
 *
 * The outbox itself lives in IndexedDB and is drained by the page. On a
 * Background Sync wake-up we message every client to drain; if no client is
 * alive we open none — the drain then happens on the next visit, which is
 * correct because the mutations are durable.
 * ============================================================================
 */

const VERSION = 'v1';
const SHELL_CACHE = `design-os-shell-${VERSION}`;
const STATIC_CACHE = `design-os-static-${VERSION}`;
const MEDIA_CACHE = `design-os-media-${VERSION}`;
const PAGE_CACHE = `design-os-pages-${VERSION}`;

const OFFLINE_URL = '/offline';
const MEDIA_CACHE_LIMIT = 60;

/** Precached on install: everything needed to boot with no network at all. */
const PRECACHE = [
  '/',
  OFFLINE_URL,
  '/manifest.webmanifest',
  '/favicon.ico',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/mark.svg',
  '/fonts/plex-ar-arabic-400.woff2',
  '/fonts/plex-ar-arabic-500.woff2',
  '/fonts/plex-ar-arabic-600.woff2',
  '/fonts/plex-ar-arabic-700.woff2',
  '/fonts/plex-ar-latin-400.woff2',
  '/fonts/plex-ar-latin-500.woff2',
  '/fonts/plex-ar-latin-600.woff2',
  '/fonts/plex-ar-latin-700.woff2',
  '/fonts/plex-mono-latin-400.woff2',
  '/fonts/plex-mono-latin-500.woff2',
];

/** Studio routes worth having warm so a cold offline launch lands somewhere. */
const WARM_ROUTES = ['/dashboard', '/review-room', '/portfolio', '/settings'];

/* -------------------------------------------------------------------------- */
/* Install / activate                                                         */
/* -------------------------------------------------------------------------- */

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      // Individually, so one 404 cannot fail the whole install.
      await Promise.all(
        PRECACHE.map(async (url) => {
          try {
            await cache.add(new Request(url, { cache: 'reload' }));
          } catch (error) {
            console.warn('[sw] precache miss', url, error);
          }
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([SHELL_CACHE, STATIC_CACHE, MEDIA_CACHE, PAGE_CACHE]);
      const names = await caches.keys();
      await Promise.all(names.filter((name) => !keep.has(name)).map((name) => caches.delete(name)));

      if (self.registration.navigationPreload) {
        await self.registration.navigationPreload.enable();
      }

      await self.clients.claim();

      // Warm the studio routes in the background; failures are irrelevant.
      const pages = await caches.open(PAGE_CACHE);
      await Promise.all(
        WARM_ROUTES.map(async (route) => {
          try {
            const response = await fetch(route, { credentials: 'same-origin' });
            if (response.ok) await pages.put(route, response.clone());
          } catch {
            /* offline at activate time — fine */
          }
        }),
      );
    })(),
  );
});

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function isSupabaseHost(url) {
  return /\.supabase\.(co|in|net)$/.test(url.hostname);
}

/** Storage object reads are cacheable media; everything else on Supabase isn't. */
function isSupabaseMedia(url) {
  return isSupabaseHost(url) && url.pathname.includes('/storage/v1/object/');
}

function isStaticAsset(url) {
  return (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/fonts/') ||
    url.pathname.startsWith('/icons/') ||
    /\.(?:woff2|ttf|otf|png|jpg|jpeg|webp|avif|svg|ico|mp4|webm|vtt)$/.test(url.pathname)
  );
}

async function trimCache(cacheName, limit) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= limit) return;
  // Oldest-inserted first: Cache API preserves insertion order.
  await Promise.all(keys.slice(0, keys.length - limit).map((key) => cache.delete(key)));
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;

  const response = await fetch(request);
  if (response.ok || response.type === 'opaque') {
    await cache.put(request, response.clone());
  }
  return response;
}

async function staleWhileRevalidate(request, cacheName, limit) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);

  const revalidate = fetch(request)
    .then(async (response) => {
      if (response.ok) {
        await cache.put(request, response.clone());
        if (limit) await trimCache(cacheName, limit);
      }
      return response;
    })
    .catch(() => null);

  if (hit) {
    // Do not await: the cached copy is served immediately.
    revalidate.catch(() => null);
    return hit;
  }

  const fresh = await revalidate;
  if (fresh) return fresh;
  return new Response('', { status: 504, statusText: 'offline' });
}

async function handleNavigation(event) {
  const { request } = event;

  try {
    const preloaded = await event.preloadResponse;
    if (preloaded) {
      const pages = await caches.open(PAGE_CACHE);
      await pages.put(request, preloaded.clone());
      return preloaded;
    }

    const response = await fetch(request);
    if (response.ok) {
      const pages = await caches.open(PAGE_CACHE);
      await pages.put(request, response.clone());
      await trimCache(PAGE_CACHE, 40);
    }
    return response;
  } catch {
    const pages = await caches.open(PAGE_CACHE);
    const cached = (await pages.match(request)) || (await pages.match(new URL(request.url).pathname));
    if (cached) return cached;

    const shell = await caches.open(SHELL_CACHE);
    const offline = await shell.match(OFFLINE_URL);
    if (offline) return offline;

    return new Response(
      '<!doctype html><html dir="rtl" lang="ar"><meta charset="utf-8"><title>غير متصل</title><body style="font-family:system-ui;background:#0B0C12;color:#EDEEF2;display:grid;place-items:center;height:100vh;margin:0"><p>لا يوجد اتصال، وهذه الصفحة غير محفوظة.</p></body></html>',
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
    );
  }
}

/* -------------------------------------------------------------------------- */
/* Fetch                                                                      */
/* -------------------------------------------------------------------------- */

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Never interfere with anything that mutates state.
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Chrome extensions and dev-only endpoints.
  if (!url.protocol.startsWith('http')) return;
  if (url.pathname.startsWith('/_next/webpack-hmr')) return;
  if (url.pathname.startsWith('/api/')) return;

  // Auth and data reads must always hit the network: caching a session or a
  // stale row would be worse than an error. Reads are served from IndexedDB
  // by the app, which is the real offline story.
  if (isSupabaseHost(url) && !isSupabaseMedia(url)) return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(event));
    return;
  }

  if (isSupabaseMedia(url)) {
    event.respondWith(staleWhileRevalidate(request, MEDIA_CACHE, MEDIA_CACHE_LIMIT));
    return;
  }

  if (url.origin === self.location.origin && isStaticAsset(url)) {
    event.respondWith(
      cacheFirst(request, url.pathname.startsWith('/_next/static/') ? STATIC_CACHE : SHELL_CACHE).catch(
        () => new Response('', { status: 504 }),
      ),
    );
    return;
  }

  // Same-origin RSC payloads and everything else: network, then cache.
  if (url.origin === self.location.origin) {
    event.respondWith(staleWhileRevalidate(request, PAGE_CACHE, 60));
  }
});

/* -------------------------------------------------------------------------- */
/* Background Sync — wake the page so it can drain the outbox                  */
/* -------------------------------------------------------------------------- */

async function askClientsToDrain() {
  const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const client of clients) {
    client.postMessage({ type: 'design-os:drain-outbox' });
  }
  return clients.length;
}

self.addEventListener('sync', (event) => {
  if (event.tag === 'design-os-outbox') {
    event.waitUntil(askClientsToDrain());
  }
});

self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'design-os-refresh') {
    event.waitUntil(askClientsToDrain());
  }
});

/* -------------------------------------------------------------------------- */
/* Messages                                                                   */
/* -------------------------------------------------------------------------- */

self.addEventListener('message', (event) => {
  const data = event.data || {};

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  /*
   * Cache a route's *document*.
   *
   * Client-side App Router navigations fetch an RSC payload, never an HTML
   * document, so a route reached by <Link> has no document in the cache — and a
   * hard reload of that URL while offline would have nothing to serve. The app
   * reports each route it visits so the document is fetched once, in the
   * background, while the connection is still available.
   */
  if (data.type === 'CACHE_PAGES' && Array.isArray(data.urls)) {
    event.waitUntil(
      (async () => {
        const cache = await caches.open(PAGE_CACHE);
        await Promise.all(
          data.urls.map(async (url) => {
            try {
              if (await cache.match(url)) return; // already have it
              const response = await fetch(url, { credentials: 'same-origin' });
              if (response.ok) await cache.put(url, response.clone());
            } catch {
              /* offline right now — it will be retried on the next visit */
            }
          }),
        );
        await trimCache(PAGE_CACHE, 60);
      })(),
    );
    return;
  }

  /* Pre-cache the media referenced by a brief so the task opens offline. */
  if (data.type === 'CACHE_URLS' && Array.isArray(data.urls)) {
    event.waitUntil(
      (async () => {
        const cache = await caches.open(MEDIA_CACHE);
        await Promise.all(
          data.urls.map(async (url) => {
            try {
              const response = await fetch(url, { credentials: 'omit' });
              if (response.ok) await cache.put(url, response.clone());
            } catch {
              /* leave it uncached */
            }
          }),
        );
        await trimCache(MEDIA_CACHE, MEDIA_CACHE_LIMIT);
      })(),
    );
    return;
  }

  if (data.type === 'CLEAR_CACHES') {
    event.waitUntil(
      (async () => {
        const names = await caches.keys();
        await Promise.all(names.map((name) => caches.delete(name)));
      })(),
    );
  }
});

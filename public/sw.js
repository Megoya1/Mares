/*
 * ============================================================================
 * DESIGN OS — SERVICE WORKER
 * ----------------------------------------------------------------------------
 * An app-shell cache. Not an offline mode.
 *
 * The earlier version of this file promised strict offline use: it cached
 * tutorial media, warmed every visited route's document, and woke the page on
 * Background Sync to drain queued file uploads. That was removed deliberately.
 * It cost storage on every device, it cost support time whenever a queued
 * upload did not arrive, and — once tutorials became paid content — it left
 * purchased video sitting in Cache Storage where anyone can pull it back out.
 * A design course is taken at a desk; the case it served was rare enough that
 * it never paid for what it cost.
 *
 * What is left is worth keeping, because it is cheap and it is not a promise:
 *
 *   /_next/static/*        → cache-first (content-hashed, immutable)
 *   /fonts, /icons         → cache-first
 *   navigations            → network-first, then /offline as a courtesy
 *   Supabase, /api/*       → untouched, always network
 *
 * That gives installability, an instant repeat load, and a readable screen
 * instead of the browser's dinosaur when the connection drops. Reads still
 * resolve from IndexedDB, which is a performance decision made in the app.
 * ============================================================================
 */

const VERSION = 'v2';
const SHELL_CACHE = `design-os-shell-${VERSION}`;
const STATIC_CACHE = `design-os-static-${VERSION}`;

const OFFLINE_URL = '/offline';

/** Precached on install: enough to render a frame with no network. */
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
      // Anything not in this set is from an older version — including the v1
      // media and page caches, which are now dropped on upgrade.
      const keep = new Set([SHELL_CACHE, STATIC_CACHE]);
      const names = await caches.keys();
      await Promise.all(names.filter((name) => !keep.has(name)).map((name) => caches.delete(name)));

      if (self.registration.navigationPreload) {
        await self.registration.navigationPreload.enable();
      }

      await self.clients.claim();
    })(),
  );
});

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function isSupabaseHost(url) {
  return /\.supabase\.(co|in|net)$/.test(url.hostname);
}

function isStaticAsset(url) {
  return (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/fonts/') ||
    url.pathname.startsWith('/icons/') ||
    /\.(?:woff2|ttf|otf|png|jpg|jpeg|webp|avif|svg|ico)$/.test(url.pathname)
  );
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

/**
 * Navigations are network-first with no document cache behind them.
 *
 * Caching documents is what made the previous version feel offline-capable, and
 * that is exactly the impression to avoid: a stale shell paired with a live
 * paywall and a live balance is worse than an honest "no connection" screen.
 */
async function handleNavigation(event) {
  try {
    const preloaded = await event.preloadResponse;
    if (preloaded) return preloaded;
    return await fetch(event.request);
  } catch {
    const shell = await caches.open(SHELL_CACHE);
    const offline = await shell.match(OFFLINE_URL);
    if (offline) return offline;

    return new Response(
      '<!doctype html><html dir="rtl" lang="ar"><meta charset="utf-8"><title>لا يوجد اتصال</title>' +
        '<body style="font-family:system-ui;background:#0C0D10;color:#EDEEF2;display:grid;place-items:center;' +
        'height:100vh;margin:0;text-align:center;padding:24px">' +
        '<div><p style="font-size:17px;margin:0 0 8px">لا يوجد اتصال بالإنترنت.</p>' +
        '<p style="font-size:14px;opacity:.65;margin:0">تحتاج المنصة اتصالًا للعمل. أعد المحاولة بعد قليل.</p></div>' +
        '</body></html>',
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

  if (!url.protocol.startsWith('http')) return;
  if (url.pathname.startsWith('/_next/webpack-hmr')) return;
  if (url.pathname.startsWith('/api/')) return;

  /*
   * Supabase is never cached. Not auth (a token), not data (a balance), and not
   * storage objects — those are paid tutorials and uploaded work, and a copy in
   * Cache Storage is a copy that outlives the subscription that bought it.
   */
  if (isSupabaseHost(url)) return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(event));
    return;
  }

  if (url.origin === self.location.origin && isStaticAsset(url)) {
    event.respondWith(
      cacheFirst(
        request,
        url.pathname.startsWith('/_next/static/') ? STATIC_CACHE : SHELL_CACHE,
      ).catch(() => new Response('', { status: 504 })),
    );
  }

  // Everything else — RSC payloads included — goes straight to the network.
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

  if (data.type === 'CLEAR_CACHES') {
    event.waitUntil(
      (async () => {
        const names = await caches.keys();
        await Promise.all(names.map((name) => caches.delete(name)));
      })(),
    );
  }
});

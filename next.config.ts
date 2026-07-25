import type { NextConfig } from 'next';

/**
 * Two deployment shapes are supported from the same source tree:
 *
 *  - `standalone` (default) — Hostinger Node.js hosting / VPS. Keeps the
 *    `/api/*` route handlers, so the Gemini key never reaches the browser.
 *  - `export`  — Hostinger shared hosting (plain `public_html`). Emits a static
 *    `out/` directory. Route handlers cannot exist in this mode, so the client
 *    audit layer degrades to "queued, audited on next online session"
 *    (see `src/lib/ai/audit-client.ts`).
 *
 * Select with `DESIGN_OS_OUTPUT=export npm run build`.
 */
const outputMode = process.env.DESIGN_OS_OUTPUT === 'export' ? 'export' : 'standalone';
const isStaticExport = outputMode === 'export';

const nextConfig: NextConfig = {
  output: outputMode,
  reactStrictMode: true,
  poweredByHeader: false,
  productionBrowserSourceMaps: false,

  // Hostinger serves the export from a plain filesystem; directory-style URLs
  // (`/dashboard/index.html`) are what Apache/LiteSpeed resolves without rules.
  trailingSlash: isStaticExport,

  images: {
    // No sharp-backed optimizer on shared hosting.
    unoptimized: isStaticExport,
    remotePatterns: [{ protocol: 'https', hostname: '*.supabase.co' }],
  },

  /*
   * Server-only routes are named `*.node.ts(x)` and are compiled only when that
   * extension is registered — i.e. in the `standalone` build. This is how one
   * source tree produces both targets without a conditional file tree.
   *
   * Scoped this way:
   *   - the `/api` route handlers: a POST handler cannot be statically exported
   *   - the public case study: it needs a server to resolve an unknown slug
   */
  pageExtensions: isStaticExport
    ? ['tsx', 'ts', 'jsx', 'js']
    : ['node.tsx', 'node.ts', 'tsx', 'ts', 'jsx', 'js'],

  // Lint runs as its own CI gate (`npm run lint`) rather than inside the build,
  // so a style nit can never block a deploy.
  experimental: {
    // Trim the client bundle: only the icons actually imported get shipped.
    optimizePackageImports: ['framer-motion'],
  },

  /*
   * Headers only exist in the Node target. Under `output: export` Apache serves
   * them instead (see deploy/hostinger/.htaccess), and declaring the key at all
   * makes Next emit a warning — so it is spread in conditionally.
   */
  ...(isStaticExport
    ? {}
    : {
        headers: async () => [
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
        ],
      },
      {
        source: '/manifest.webmanifest',
        headers: [{ key: 'Content-Type', value: 'application/manifest+json' }],
      },
      {
        source: '/fonts/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
          {
            source: '/:path*',
            headers: [
              { key: 'X-Content-Type-Options', value: 'nosniff' },
              { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
              { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
              { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
            ],
          },
        ],
      }),
};

export default nextConfig;

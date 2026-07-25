# Deployment — GitHub → Hostinger

Design OS builds two ways from one source tree. Pick the target first, because it decides whether
the Gemini audit endpoints and public case-study links exist.

| | Node.js hosting / VPS | Shared hosting (`public_html`) |
| --- | --- | --- |
| Build | `npm run build` (`standalone`) | `npm run build:static` (`export`) |
| `/api/audit`, `/api/extract` | ✅ | ❌ — audits degrade to "queued" |
| `/case/<slug>` public links | ✅ SSG + on-demand | ❌ route emits nothing |
| `proxy.ts` session refresh | ✅ | ❌ (client guard still applies) |
| Offline PWA | ✅ | ✅ |
| **Recommended** | **yes** | only if Node is unavailable |

---

## 1. Supabase

```bash
# Link and push the schema
supabase link --project-ref <your-project-ref>
supabase db push
```

Then in the dashboard:

1. **Authentication → URL Configuration**
   * Site URL: `https://your-domain.com`
   * Redirect URLs: `https://your-domain.com/auth/callback`
2. **Authentication → Providers** — enable Email; enable Google if you want the OAuth button
   (its redirect is `https://<project>.supabase.co/auth/v1/callback`).
3. **Authentication → Email** — turn confirmations **on** for production. The local config has
   them off so the Day 1 Shock is reachable without an inbox round-trip.
4. **Storage** — the three buckets (`submissions`, `portfolio-covers`, `hints`) are created by
   migration `…_rls.sql`. Upload tool tutorials to `hints/<tool_slug>/…` to activate the hint
   player.
5. Copy the API keys from **Settings → API**.

---

## 2. GitHub secrets

`Settings → Secrets and variables → Actions`:

| Secret | Notes |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Safe to expose; RLS governs access |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Safe to expose |
| `NEXT_PUBLIC_SITE_URL` | `https://your-domain.com`, no trailing slash |
| `HOSTINGER_SFTP_HOST` | e.g. `147.79.x.x` |
| `HOSTINGER_SFTP_USER` | from hPanel → Files → FTP Accounts |
| `HOSTINGER_SFTP_PASSWORD` | |
| `HOSTINGER_SFTP_PORT` | usually `65002` |
| `HOSTINGER_REMOTE_PATH` | `/home/<user>/public_html` (static) or `/home/<user>/design-os` (Node) |

`SUPABASE_SERVICE_ROLE_KEY` and `GEMINI_API_KEY` are **runtime** secrets, not build secrets. They
belong in the server's environment (step 3), never in a GitHub Actions build step and never
prefixed with `NEXT_PUBLIC_`.

`.github/workflows/deploy-hostinger.yml` runs the static target on every push to `main`, and the
Node target via **Actions → Deploy to Hostinger → Run workflow → target: node**.

---

## 3a. Node.js hosting (recommended)

**hPanel → Advanced → Node.js**

1. Create an application:
   * Node version **20+**
   * Application root: `design-os`
   * Startup file: `server.js`
2. Add environment variables:

   ```
   NODE_ENV=production
   HOSTNAME=0.0.0.0
   NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key>
   NEXT_PUBLIC_SITE_URL=https://your-domain.com
   SUPABASE_SERVICE_ROLE_KEY=<service role key>
   GEMINI_API_KEY=<from Google AI Studio>
   GEMINI_MODEL=gemini-2.5-flash
   ```
3. Run the `node` deploy workflow. It assembles the release layout Next does **not** assemble for
   you — `standalone` omits `public/` and `.next/static`, so the workflow copies both in:

   ```
   design-os/
   ├── server.js
   ├── .next/static/
   ├── public/
   ├── node_modules/          (bundled by standalone)
   └── ecosystem.config.cjs
   ```
4. Start it. Via the panel, or over SSH with PM2:

   ```bash
   cd ~/design-os
   npm install -g pm2
   pm2 start ecosystem.config.cjs --env production
   pm2 save && pm2 startup
   ```

If you terminate TLS at Hostinger's proxy, no extra config is needed — Next reads
`X-Forwarded-Proto`.

---

## 3b. Shared hosting (static export)

1. Run the `static` workflow (automatic on push to `main`).
2. It copies `deploy/hostinger/.htaccess` into `out/` before upload. That file is not optional —
   it sets `Cache-Control: no-store` on `sw.js` (**a cached service worker means deploys never
   take effect**), long-caches hashed assets, serves `application/manifest+json`, forces HTTPS,
   and resolves the directory-style URLs produced by `trailingSlash: true`.
3. Verify after the first deploy:

   ```bash
   curl -sI https://your-domain.com/sw.js | grep -i cache-control
   # expect: no-cache, no-store, must-revalidate
   ```

---

## 4. Post-deploy checklist

```bash
curl -sI https://your-domain.com/sw.js | grep -i cache-control      # no-store
curl -s  https://your-domain.com/manifest.webmanifest | head -3     # valid JSON
curl -s  https://your-domain.com/ | grep -o 'dir="rtl"'             # RTL present
```

In the browser:

- [ ] Lighthouse → Installable PWA, no manifest errors
- [ ] DevTools → Application → Service Workers: activated, scope `/`
- [ ] Sign up → the Day 1 Shock appears immediately and credits land
- [ ] DevTools → Network → **Offline**: dashboard and briefs still render; attach a file and
      submit; the header chip reads "غير متصل"
- [ ] Back online: the queue drains and the chip returns to "محفوظ"
- [ ] Publish a portfolio → `/case/<slug>` loads for a signed-out visitor (Node target)
- [ ] Print the case study → A4, watermark present, controls hidden

---

## Troubleshooting

**Old version keeps loading.** The service worker is cached. Confirm `Cache-Control: no-store` on
`/sw.js`, then hard-reload once. The in-app "تحديث" banner handles this for users.

**Auth redirects to `localhost`.** `NEXT_PUBLIC_SITE_URL` was missing at build time, or the
Supabase Site URL is still the default.

**Audits never complete.** `GEMINI_API_KEY` is missing → `/api/audit` returns **501**, which the
client treats as "audits are switched off" and stops retrying. Submissions are unaffected by
design. Check the Node app's environment, not the build secrets.

**`/case/<slug>` 404s.** The portfolio is not published (`is_public = false`), or you are on the
static target where that route emits nothing.

**Files upload but never attach.** The storage policies expect the path prefix `{user_id}/…`.
Confirm migration `…_rls.sql` applied and the `submissions` bucket exists.

**Blank page, console error about `crypto.randomUUID`.** The page is being served over plain HTTP.
`crypto.subtle` and friends require a secure context — enable SSL.

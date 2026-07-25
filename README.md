# Design OS

**Apprenticeship OS / Agency Simulator** — an EdTech 3.0 platform where learners don't take a
course, they take a job. Fourteen days inside a simulated design studio: a client brief every day,
one deliverable, a live art-director critique, and a case study at the end that is actually worth
sending to someone.

The entire interface is Arabic and strictly right-to-left.

---

## Why it is built this way

Three product decisions drive most of the architecture:

**Briefs replace lectures.** There is no video curriculum. Each day hands the learner a client
email with constraints and a deadline. The tool tutorial exists — but it is locked behind a credit
cost, so reaching for it is a deliberate choice made *after* struggling, not the default first step.

**Local-first, not "offline-friendly."** Every screen renders from IndexedDB; the network is a
background refresh. A learner on hotel wifi, in a lift, or on a metered connection composes work,
attaches files and submits — and the durable outbox replays it exactly once when the connection
returns. This also means the app runs with **zero configuration**: with no Supabase project
connected it simply never reconciles, which is how the demo mode works.

**The model measures, it never writes.** Gemini is used as a structured extractor bound to a JSON
schema: counts, booleans, and short factual observations. It produces no feedback prose,
encouragement or coaching copy. The art director gives the opinion; the model gives the
measurements. Filler text would actively devalue the live review the product is built around.

---

## Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router, Turbopack), React 19 |
| Language | TypeScript, `strict` + `noUncheckedIndexedAccess` |
| Styling | Tailwind CSS v4 (CSS-first `@theme`), Framer Motion |
| Backend | Supabase — Postgres, Row Level Security, Auth, Storage |
| Offline | Hand-written service worker + IndexedDB (`idb`) + Background Sync |
| AI | Google Gemini, structured output only (`responseSchema`) |
| Fonts | IBM Plex Sans Arabic + IBM Plex Mono, self-hosted and subset |

---

## Quick start

```bash
npm install
npm run dev          # http://localhost:3000
```

That's it. No environment variables required — the app boots into a fully functional local-only
mode with the complete 14-day curriculum seeded into IndexedDB.

To connect a real backend:

```bash
cp .env.example .env.local     # fill in the Supabase + Gemini values
supabase start                 # or point at a hosted project
supabase db reset              # applies migrations + seed
```

### Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build (`standalone` — keeps `/api` routes) |
| `npm run build:static` | Static export to `out/` (shared hosting; no `/api`) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint (flat config, React Compiler rules on) |
| `npm run verify` | typecheck → lint → build |
| `npm run icons` | Regenerate the PWA icon set and social card |
| `npm run db:reset` | Reapply migrations and seed |
| `npm run db:types` | Regenerate `src/types/database.ts` from the live schema |

---

## File structure

```
├── deploy/hostinger/           # .htaccess (shared) + PM2 ecosystem file (Node)
├── scripts/generate-icons.mjs  # SVG → PNG icon + OG card generator (sharp)
├── supabase/
│   ├── config.toml
│   └── migrations/
│       ├── …_schema.sql        # tables, functions, triggers, views
│       ├── …_rls.sql           # RLS policies, column grants, storage policies
│       └── …_seed.sql          # 14-day curriculum + review calendar
├── public/
│   ├── sw.js                   # service worker (hand-written, no build step)
│   ├── manifest.webmanifest
│   ├── fonts/                  # self-hosted woff2 subsets
│   └── icons/
└── src/
    ├── app/
    │   ├── layout.tsx              # <html dir="rtl" lang="ar">
    │   ├── page.tsx                # landing
    │   ├── login/ · onboarding/    # auth + Day 1 Shock
    │   ├── (studio)/               # authenticated shell (route group)
    │   │   ├── dashboard/          # 14-day sprint tracker
    │   │   ├── task/[id]/          # server shell + client workspace
    │   │   ├── review-room/        # live art-director session
    │   │   ├── portfolio/          # case-study exporter
    │   │   └── settings/
    │   ├── case/[slug]/page.node.tsx   # public case study — Node target only
    │   ├── auth/callback/page.tsx      # PKCE exchange (client; works in both)
    │   └── api/{audit,extract}/route.node.ts   # Gemini handlers, server-only
    ├── components/
    │   ├── ui/                     # design-system primitives
    │   ├── shell/                  # header, nav, sync indicator
    │   ├── onboarding/ sprint/ task/ portfolio/
    │   ├── theme.tsx               # data-theme store, no flash
    │   └── offline-provider.tsx    # SW registration, sync engine lifecycle
    ├── lib/
    │   ├── data/{content,repo}.ts  # local curriculum + the repository
    │   ├── offline/{db,outbox,sync}.ts
    │   ├── supabase/{client,server,admin,public}.ts
    │   ├── ai/gemini.ts            # structured extraction only
    │   └── {env,format,utils,auth}.ts
    ├── hooks/{use-repo,use-external}.ts
    ├── types/database.ts
    └── proxy.ts                    # Next 16 proxy (formerly middleware)
```

---

## Architecture

### Local-first data flow

```
                    ┌──────────────── reads ─────────────────┐
                    │                                        │
  UI ──► repository ──► IndexedDB  ◄──── refreshFromServer ──┴── Supabase
           │                ▲
           │ writes         │ replay (exactly once)
           └──► outbox ─────┴──────────► sync engine ──► Supabase RPC / Storage
```

* **Reads** never touch the network. Every screen resolves from IndexedDB, so behaviour is
  identical online, offline, and unconfigured.
* **Writes** land locally *and* in a durable outbox in the same flow. The outbox drains in
  insertion order within a `groupKey`, so file uploads always precede the submission row that
  references them. Retries use exponential backoff capped at five minutes; after eight failures an
  entry is parked and surfaced in the sync panel rather than retried forever.
* **Idempotency** is the linchpin: `submissions.client_uuid` and
  `credit_ledger.idempotency_key` are minted on the device before a row ever reaches the server, so
  replaying a queued mutation is a no-op instead of a duplicate.

### Service worker strategies

| Request | Strategy |
| --- | --- |
| Navigations | network-first → page cache → `/offline` |
| `/_next/static/*` | cache-first (content-hashed, immutable) |
| `/fonts`, `/icons` | cache-first |
| Supabase Storage objects | stale-while-revalidate, LRU-trimmed to 60 entries |
| Supabase REST / Auth | **network-only** — never cache a token or a stale row |
| `/api/*` | network-only |

Background Sync (`design-os-outbox`) wakes the page to drain the queue; Safari has no Background
Sync, so the in-page engine picks it up on the next visit. The mutations are durable either way.

One subtlety worth knowing: a client-side App Router navigation fetches an **RSC payload**, never an
HTML document, so a route reached via `<Link>` has no document in the cache — and a hard reload of
that URL while offline would fall through to `/offline`. The app therefore reports each route it
visits to the worker (`CACHE_PAGES`), which fetches that document once in the background. Verified:
a cold offline reload of `/task/<id>` renders the brief, the paid hint, and the credit balance.

### Security model

Deny by default. Every table has RLS enabled with no permissive fallback.

* **Credits never move from the client.** `user_credits` is a materialised balance maintained by a
  trigger over the append-only `credit_ledger`, and spends go through `award_credits()`, a
  SECURITY DEFINER function that takes a row lock. Double-spend is impossible from the browser.
* **Answer keys and paid media are protected by column-level `GRANT`s**, because RLS is row-level
  and cannot hide a column. `tasks.solution` and `tasks.hint_media` are revoked from
  `authenticated`; the only paths to them are `complete_day_one()` and `get_task_hint()`.
* **Grades are not self-serve.** The audit columns on `submissions` are revoked from learners, so
  `/api/audit` writes them with the service role after verifying identity from the learner's own
  token (RLS still decides what it can read).
* **The public case study needs no table grants at all.** Anonymous visitors get exactly two
  entry points: `get_public_case_study()` and `bump_portfolio_views()`.

### RTL

`dir="rtl"` on `<html>` is what makes every logical utility resolve correctly. The codebase uses
`ms-/me-/ps-/pe-/start-/end-/border-s/border-e/rounded-s/rounded-e` throughout — no physical
`ml-/mr-/pl-/pr-` anywhere.

Two Arabic-specific traps worth knowing about, both handled in `src/lib/format.ts`:

1. **`ar-SA` defaults to the Islamic calendar in `Intl`**, silently turning "25 July" into a Hijri
   date. Every formatter pins `ca-gregory`.
2. **Bidi rule W2** turns a European number that follows an Arabic letter into an Arabic-Number
   type, which reorders it. So numerals are pinned to `nu-latn`, composite numeric strings are
   isolated in `.num` spans (`direction: ltr; unicode-bidi: isolate`), and Arabic letters are never
   placed inside one — which is also why times are formatted 24-hour, with no "م/ص" day period.

---

## Database

Nine core tables plus telemetry. Full DDL in `supabase/migrations/`.

| Table | Purpose |
| --- | --- |
| `profiles` | Extends `auth.users`; carries the Day 1 Shock activation record |
| `cohorts` | Groups learners under an art director |
| `sprints` · `sprint_days` · `tasks` | The curriculum. `tasks` holds the brief, deliverable spec, acceptance criteria, credit reward, hint price, and the interactive payload |
| `enrollments` | Progress, streak, current day |
| `submissions` | Learner work + **offline sync status** (`sync_status`, `sync_attempts`, `device_id`, `client_uuid`) + the AI audit |
| `user_credits` · `credit_ledger` | Materialised balance over an append-only ledger |
| `hint_unlocks` | Which tutorials have been paid for |
| `review_sessions` · `review_rsvps` | The live review calendar |
| `portfolios` · `portfolio_items` | The exporter |

Key functions: `award_credits`, `unlock_hint`, `upsert_submission`, `complete_day_one`,
`get_task_hint`, `is_day_unlocked`, `get_public_case_study`. The `v_sprint_board` view joins
days × tasks × submissions × unlock state for the dashboard.

### Storage buckets

| Bucket | Public | Contents |
| --- | --- | --- |
| `submissions` | no | Learner work, scoped to `{user_id}/…` |
| `portfolio-covers` | yes | Case-study imagery (public by design) |
| `hints` | no | Tool tutorials, readable only after `unlock_hint()` was paid |

---

## Deployment

See **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** for the full GitHub → Hostinger runbook.

### The `*.node.ts(x)` convention

Server-only routes are named `page.node.tsx` / `route.node.ts` and are compiled
**only when that extension is registered** — which `next.config.ts` does for the
`standalone` target and not for `export`. That is how one source tree produces
both shapes with no conditional file juggling:

| File | Why it is Node-only |
| --- | --- |
| `api/*/route.node.ts` | A POST handler cannot be statically exported |
| `case/[slug]/page.node.tsx` | Needs a server to resolve a slug published after build |

Everything else — including the auth callback — works in both targets. `/task/[id]`
is a thin server shell that declares `generateStaticParams()` (so the export can
enumerate it) wrapping a client workspace that reads from IndexedDB.

Two build shapes come out of the same source tree:

* **`standalone`** (default) — Hostinger Node.js hosting or a VPS. Keeps the `/api/*` route
  handlers, so the Gemini key stays server-side and the public case study renders on demand.
  **This is the recommended target.**
* **`export`** (`npm run build:static`) — Hostinger shared hosting. Emits a static `out/`.
  Route handlers cannot exist, so the audit layer degrades to "queued, audited next online
  session" and public case-study links require the Node target.

---

## Known limitations

Stated plainly rather than hidden:

* **Hint videos are not included.** `tasks.hint_media` points at paths in the private `hints`
  bucket; upload real media there and the player picks it up. Until then the unlocked hint shows
  its chapter outline, which is real content, and says so.
* **Public case-study links need the Node deployment.** In the static-export build the route emits
  nothing, and `/case/<slug>` explains that rather than 404-ing.
* **`portfolio_items.cover_path` is not wired to an uploader yet.** Items fall back to a
  deterministic generated cover; the schema, bucket and policies for real covers are in place.
* **PDF export uses the browser print pipeline** (`window.print()` against a tuned `@media print`
  stylesheet, A4). This is deliberate — no headless-Chrome dependency to run, and the learner gets
  a real system save dialog.

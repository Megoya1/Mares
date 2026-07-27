# Design OS

**Apprenticeship OS / Agency Simulator** — an EdTech 3.0 platform where learners don't take a
course, they take a job. Fourteen days inside a simulated design studio: a client brief every day,
one deliverable, a live art-director critique, and a case study at the end that is actually worth
sending to someone.

Three tracks — أسس التصميم, الفوتوشوب, تجربة المستخدم — of fourteen challenges each, all critiqued
by **ماجد أحمد**, art director, twenty-five years.

The entire interface is Arabic and strictly right-to-left.

---

## Why it is built this way

Three product decisions drive most of the architecture:

**Briefs replace lectures.** There is no video curriculum. Each day hands the learner a client
email with constraints, a deadline, and three client scenarios to choose between. The tool tutorial
comes with it — but it stays shut until a first attempt, so reaching for it is a deliberate choice
made *after* struggling, not the default first step.

**Credits are spent, never earned.** They enter an account two ways — a subscription that grants a
fixed number every billing month, or a pack bought outright — and leave it exactly one way:
unlocking a challenge. Finishing a challenge pays *nothing* back. What it pays is the pass: a score
from the art director, a critique with their name on it, a day marked done, a case study that can
be shown. Crediting work back into the balance would make the sprint self-funding after the first
purchase, which is the one thing a paid platform cannot let happen. Exactly one challenge is free
per account, whichever the learner opens first, on top of the always-free 60-second taster.

That rule is enforced in Postgres, not in the client: `settle_purchase` and `grant_due_credits` are
the only two functions that can create credits, both are revoked from every client role, and both
are reachable only by the service role — from a signature-verified gateway callback and from the
scheduler respectively.

**A cache, not an offline mode.** Every screen renders from IndexedDB and the network is a
background refresh — a performance decision, not a feature. The platform does not promise offline
use: media is not pre-cached, files are not queued on the device, and there is no background sync.
Those cost real storage and real support time for a case that barely exists in a course people take
at a desk, and once tutorials became paid content, a copy sitting in Cache Storage was a copy that
outlives the subscription that bought it. What survives is small: a write queue that retries JSON
mutations through a flaky connection. The same cache is why the app runs with **zero
configuration** — with no Supabase project connected it simply never reconciles, which is the demo
mode.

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
| Caching | Hand-written service worker (app shell only) + IndexedDB (`idb`) |
| Payments | Provider seam with a demo implementation; Moyasar hosted invoices when configured |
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

### Data flow

```
                    ┌──────────────── reads ─────────────────┐
                    │                                        │
  UI ──► repository ──► IndexedDB  ◄──── refreshFromServer ──┴── Supabase
           │                ▲
           │ writes         │ replay (exactly once)
           └──► outbox ─────┴──────────► sync engine ──► Supabase RPC

  files ──────────────────────────────────────────────────► Supabase Storage
                                                             (direct, with progress)
```

* **Reads** never touch the network. Every screen resolves from IndexedDB, so the first paint never
  waits on a round trip and a dropped request never blanks a screen.
* **Writes** land locally *and* in a retry queue. Only small JSON mutations pass through it —
  submissions, notes, RSVPs, profile edits. Retries use exponential backoff capped at five minutes;
  after eight failures an entry is parked and surfaced in the sync panel rather than retried forever.
* **Files upload directly**, with per-file progress and per-file failure. They used to be held in
  IndexedDB and queued; that meant paying for a copy on the device, a copy in storage, and every
  support conversation about the copy that never arrived. An upload now either succeeds or says why.
* **Idempotency** is the linchpin: `submissions.client_uuid` and `credit_ledger.idempotency_key` are
  minted on the device before a row ever reaches the server, so replaying a queued mutation — or a
  payment gateway retrying its callback — is a no-op instead of a duplicate.

### Service worker strategies

| Request | Strategy |
| --- | --- |
| Navigations | network-first → `/offline` |
| `/_next/static/*` | cache-first (content-hashed, immutable) |
| `/fonts`, `/icons` | cache-first |
| Everything on Supabase | **network-only** — never cached |
| `/api/*` | network-only |

Supabase is untouched across the board, and that includes Storage. Not auth (a token), not data (a
balance), and not objects — those are paid tutorials and uploaded work, and a copy in Cache Storage
outlives the subscription that bought it.

Documents are deliberately *not* cached either. A stale shell paired with a live paywall and a live
balance is worse than an honest "no connection" screen, which is what `/offline` now says.

### Security model

Deny by default. Every table has RLS enabled with no permissive fallback.

* **Credits never move from the client.** `user_credits` is a materialised balance maintained by a
  trigger over the append-only `credit_ledger`, and spends go through `award_credits()`, a
  SECURITY DEFINER function that takes a row lock. Double-spend is impossible from the browser.
* **Money enters in exactly one place.** `settle_purchase()` and `grant_due_credits()` are the only
  functions that can create credits from nothing. Both are revoked from `anon` and `authenticated`,
  so the only callers are the signature-verified gateway callback and the scheduler. A browser with
  the developer console open cannot talk its own balance upwards.
* **Prices are re-derived server-side.** `unlock_challenge()` reads `tasks.credit_cost` itself, and
  `/api/checkout` reads its own catalogue — a client that could name its own price could name zero.
  The checkout callback reads the amount from our `purchases` row, never from the gateway payload.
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

Full DDL in `supabase/migrations/`. The seed is **generated** from the TypeScript curriculum —
forty-two days of prose kept in two places would drift, and the drift would only surface when a
learner saw a different brief from the one being reviewed against:

```bash
npm run seed:generate    # rewrites supabase/migrations/*_seed.sql
```

| Table | Purpose |
| --- | --- |
| `profiles` | Extends `auth.users`; carries the Day 1 Shock activation record |
| `cohorts` | Groups learners under an art director |
| `sprints` · `sprint_days` · `tasks` | The curriculum. `tasks` holds the four sheet columns (objective, assignment, variants, deliverable), the deliverable spec, acceptance criteria, `credit_cost`, and the interactive payload |
| `plans` · `credit_packs` | The price list. Mirrored in `src/lib/data/catalogue.ts` for rendering and re-derived server-side at checkout |
| `subscriptions` · `purchases` | Billing state and receipts. Only `cancel_at_period_end` is writable by a learner |
| `challenge_unlocks` | What has been paid for. A partial unique index makes "one free challenge per learner" an invariant of the database |
| `enrollments` | Progress, streak, current day |
| `submissions` | Learner work + retry state (`sync_status`, `sync_attempts`, `device_id`, `client_uuid`) + the chosen variant + the AI audit |
| `user_credits` · `credit_ledger` | Materialised balance over an append-only ledger |
| `hint_unlocks` | Which tutorials have been paid for |
| `review_sessions` · `review_rsvps` | The live review calendar |
| `portfolios` · `portfolio_items` | The exporter |

Key functions: `award_credits`, `unlock_challenge`, `settle_purchase`, `grant_due_credits`,
`reveal_hint`, `upsert_submission`, `complete_day_one`,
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

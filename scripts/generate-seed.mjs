#!/usr/bin/env node
/**
 * Generates `supabase/migrations/*_seed.sql` from the TypeScript curriculum.
 *
 * Why generate rather than hand-write: the curriculum is 42 days × 4 prose
 * columns × 3 client scenarios, and it exists in two places that must agree —
 * `src/lib/data/curriculum.ts`, which the app renders from, and the seed the
 * database is built from. Transcribing that by hand guarantees drift, and the
 * drift would be invisible until a learner saw a different brief from the one
 * the art director was reviewing against.
 *
 * So the TypeScript is the single source of truth and the SQL is a build
 * artefact. Re-run after any curriculum change:
 *
 *     npm run seed:generate
 *
 * The generated file is committed, because a Supabase migration has to be
 * applicable without a Node toolchain.
 *
 * Implementation note: Node ≥22.18 strips TypeScript annotations natively, so
 * the curriculum modules are imported directly. The only obstacle is the `@/`
 * path alias, which nothing resolves at runtime — so the sources are copied to a
 * temporary directory with those specifiers rewritten. Type-only imports vanish
 * with the annotations, which is why rewriting them to relative paths is enough.
 */

import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = join(ROOT, 'supabase/migrations/20260101000200_seed.sql');

const MODULES = ['curriculum', 'shocks', 'hints'];

/* -------------------------------------------------------------------------- */
/* Load the curriculum                                                        */
/* -------------------------------------------------------------------------- */

async function loadCurriculum() {
  const dir = await mkdtemp(join(tmpdir(), 'design-os-seed-'));

  try {
    for (const name of MODULES) {
      const source = await readFile(join(ROOT, 'src/lib/data', `${name}.ts`), 'utf8');
      const rewritten = source
        // Types are erased at runtime, so the specifier only has to parse.
        .replace(/from '@\/types\/database'/g, "from './types.ts'")
        .replace(/from '@\/lib\/data\/(\w+)'/g, "from './$1.ts'");
      await writeFile(join(dir, `${name}.ts`), rewritten);
    }

    // A stub for the type-only import: erased before it is ever resolved, but
    // the module graph is still walked, so the file has to exist.
    await writeFile(join(dir, 'types.ts'), 'export {};\n');

    const curriculum = await import(pathToFileURL(join(dir, 'curriculum.ts')).href);
    const shocks = await import(pathToFileURL(join(dir, 'shocks.ts')).href);
    return { curriculum, shocks };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/* -------------------------------------------------------------------------- */
/* SQL literals                                                               */
/* -------------------------------------------------------------------------- */

/** Single-quoted SQL string with quotes doubled. NULL for null/undefined. */
function lit(value) {
  if (value === null || value === undefined) return 'NULL';
  return `'${String(value).replace(/'/g, "''")}'`;
}

function jsonb(value) {
  return `${lit(JSON.stringify(value))}::jsonb`;
}

/** Postgres text[] literal. */
function textArray(values) {
  if (!values || values.length === 0) return "'{}'::text[]";
  const inner = values.map((v) => `'${String(v).replace(/'/g, "''")}'`).join(', ');
  return `ARRAY[${inner}]::text[]`;
}

function bool(value) {
  return value ? 'true' : 'false';
}

/* -------------------------------------------------------------------------- */
/* Emit                                                                       */
/* -------------------------------------------------------------------------- */

function header(director, trackCount, dayCount, taskCount) {
  return `-- =============================================================================
-- DESIGN OS — SEED
--
--   GENERATED FILE. DO NOT EDIT BY HAND.
--   Source: src/lib/data/{curriculum,shocks}.ts
--   Regenerate: npm run seed:generate
--
-- The curriculum lives in TypeScript because that is what the application
-- renders from; this file is derived so the database and the UI can never
-- disagree about what a given day asks for. Editing it directly would create
-- exactly the drift the generator exists to prevent.
--
-- Contents: ${trackCount} tracks, ${dayCount} days, ${taskCount} challenges,
-- the three onboarding tasters, the plan catalogue, and the review calendar —
-- all led by ${director.name} (${director.role}).
--
-- Idempotent: every insert is ON CONFLICT DO UPDATE, so re-running syncs an
-- existing project to the current curriculum instead of failing.
-- =============================================================================

begin;

`;
}

function emitCohort(curriculum) {
  const { COHORT_ID, ART_DIRECTOR } = curriculum;
  return `-- ----------------------------------------------------------------- cohort --
insert into public.cohorts (id, slug, name, starts_on, ends_on, timezone, seats)
values (
  ${lit(COHORT_ID)},
  'batch-01',
  ${lit('الدفعة الأولى · استوديو Design OS')},
  current_date - 3,
  current_date + 60,
  'Asia/Riyadh',
  40
)
on conflict (id) do update
  set name = excluded.name,
      starts_on = excluded.starts_on,
      ends_on = excluded.ends_on,
      seats = excluded.seats;

-- The art director's identity travels with the review sessions below, so a
-- project seeded without a matching auth user still renders correctly:
-- ${ART_DIRECTOR.name} — ${ART_DIRECTOR.role}.

`;
}

function emitPlans(plans, packs) {
  const planRows = plans
    .map(
      (plan) => `  (
    ${lit(plan.slug)},
    ${lit(plan.title)},
    ${lit(plan.tagline)},
    ${plan.price_minor},
    'SAR',
    ${lit(plan.interval)},
    ${plan.monthly_credits},
    ${plan.activation_bonus},
    ${textArray(plan.features)},
    ${bool(plan.is_default)}
  )`,
    )
    .join(',\n');

  const packRows = packs
    .map(
      (pack) => `  (
    ${lit(pack.slug)},
    ${lit(pack.title)},
    ${pack.credits},
    ${pack.price_minor},
    'SAR',
    ${bool(pack.best_value)}
  )`,
    )
    .join(',\n');

  return `-- ------------------------------------------------------------------ plans --
-- Prices are integer halalas. The application keeps its own copy of this
-- catalogue for rendering, and /api/checkout re-derives every amount from the
-- server side — a price that arrives from a browser is a price a browser chose.
insert into public.plans (
  slug, title, tagline, price_minor, currency, interval,
  monthly_credits, activation_bonus, features, is_default
)
values
${planRows}
on conflict (slug) do update
  set title = excluded.title,
      tagline = excluded.tagline,
      price_minor = excluded.price_minor,
      interval = excluded.interval,
      monthly_credits = excluded.monthly_credits,
      activation_bonus = excluded.activation_bonus,
      features = excluded.features,
      is_default = excluded.is_default;

insert into public.credit_packs (slug, title, credits, price_minor, currency, best_value)
values
${packRows}
on conflict (slug) do update
  set title = excluded.title,
      credits = excluded.credits,
      price_minor = excluded.price_minor,
      best_value = excluded.best_value;

`;
}

function emitSprints(sprints) {
  const rows = sprints
    .map(
      (sprint) => `  (
    ${lit(sprint.id)},
    ${lit(sprint.slug)},
    ${lit(sprint.title)},
    ${lit(sprint.subtitle)},
    ${lit(sprint.description)},
    ${lit(sprint.discipline)},
    ${sprint.duration_days},
    ${sprint.difficulty},
    ${lit(sprint.cover_gradient)},
    ${bool(sprint.is_published)}
  )`,
    )
    .join(',\n');

  return `-- ----------------------------------------------------------------- tracks --
insert into public.sprints (
  id, slug, title, subtitle, description, discipline,
  duration_days, difficulty, cover_gradient, is_published
)
values
${rows}
on conflict (id) do update
  set slug = excluded.slug,
      title = excluded.title,
      subtitle = excluded.subtitle,
      description = excluded.description,
      discipline = excluded.discipline,
      duration_days = excluded.duration_days,
      difficulty = excluded.difficulty,
      cover_gradient = excluded.cover_gradient,
      is_published = excluded.is_published;

`;
}

function emitDays(days) {
  const rows = days
    .map(
      (day) => `  (
    ${lit(day.id)},
    ${lit(day.sprint_id)},
    ${day.day_number},
    ${lit(day.title)},
    ${lit(day.theme)},
    ${day.unlock_offset},
    ${bool(day.is_milestone)}
  )`,
    )
    .join(',\n');

  return `-- ------------------------------------------------------------------- days --
insert into public.sprint_days (
  id, sprint_id, day_number, title, theme, unlock_offset, is_milestone
)
values
${rows}
on conflict (id) do update
  set sprint_id = excluded.sprint_id,
      day_number = excluded.day_number,
      title = excluded.title,
      theme = excluded.theme,
      unlock_offset = excluded.unlock_offset,
      is_milestone = excluded.is_milestone;

`;
}

function emitTasks(tasks, comment) {
  const rows = tasks
    .map(
      (task) => `  (
    ${lit(task.id)},
    ${lit(task.sprint_day_id)},
    ${task.order_index},
    ${lit(task.kind)}::public.task_kind,
    ${lit(task.title)},
    ${lit(task.skill_objective)},
    ${lit(task.assignment)},
    ${jsonb(task.variants)},
    ${lit(task.deliverable)},
    ${lit(task.client_name)},
    ${lit(task.client_logo_hint)},
    ${lit(task.client_brief)},
    ${jsonb(task.deliverable_spec)},
    ${jsonb(task.acceptance_criteria)},
    ${task.estimated_minutes},
    ${task.credit_cost},
    ${lit(task.tool_slug)},
    ${bool(task.is_day_one_shock)},
    ${jsonb(task.payload)},
    ${bool(task.requires_upload)}
  )`,
    )
    .join(',\n');

  return `-- ${comment}
insert into public.tasks (
  id, sprint_day_id, order_index, kind, title,
  skill_objective, assignment, variants, deliverable,
  client_name, client_logo_hint, client_brief,
  deliverable_spec, acceptance_criteria,
  estimated_minutes, credit_cost, tool_slug,
  is_day_one_shock, payload, requires_upload
)
values
${rows}
on conflict (id) do update
  set sprint_day_id = excluded.sprint_day_id,
      order_index = excluded.order_index,
      kind = excluded.kind,
      title = excluded.title,
      skill_objective = excluded.skill_objective,
      assignment = excluded.assignment,
      variants = excluded.variants,
      deliverable = excluded.deliverable,
      client_name = excluded.client_name,
      client_logo_hint = excluded.client_logo_hint,
      client_brief = excluded.client_brief,
      deliverable_spec = excluded.deliverable_spec,
      acceptance_criteria = excluded.acceptance_criteria,
      estimated_minutes = excluded.estimated_minutes,
      credit_cost = excluded.credit_cost,
      tool_slug = excluded.tool_slug,
      is_day_one_shock = excluded.is_day_one_shock,
      payload = excluded.payload,
      requires_upload = excluded.requires_upload;

`;
}

function emitSolutions(shocks) {
  const { SHOCK_TASK_IDS, SHOCK_SOLUTIONS } = shocks;

  const rows = Object.entries(SHOCK_TASK_IDS)
    .map(([track, id]) => `  (${lit(id)}, ${jsonb(SHOCK_SOLUTIONS[track])})`)
    .join(',\n');

  return `-- -------------------------------------------------- taster answer keys --
-- The column that holds these is revoked from every learner role (see the RLS
-- migration), so the answer is only ever compared inside \`complete_day_one\`.
-- A key readable by the client is not a key.
update public.tasks as t
   set solution = v.solution
  from (values
${rows}
       ) as v(id, solution)
 where t.id = v.id::uuid;

`;
}

function emitSessions(sessions) {
  const rows = sessions
    .map((session) => {
      // Anchored to the seeding date so a freshly seeded project always has a
      // plausible calendar rather than dates in 2026.
      const offsetDays = Math.round(
        (new Date(session.starts_at).getTime() - Date.now()) / 86_400_000,
      );
      const startTime = new Date(session.starts_at);
      const endTime = new Date(session.ends_at);
      const startClock = `${String(startTime.getHours()).padStart(2, '0')}:${String(startTime.getMinutes()).padStart(2, '0')}`;
      const endClock = `${String(endTime.getHours()).padStart(2, '0')}:${String(endTime.getMinutes()).padStart(2, '0')}`;

      return `  (
    ${lit(session.id)},
    ${lit(session.cohort_id)},
    ${lit(session.sprint_id)},
    ${lit(session.title)},
    ${jsonb(session.agenda)},
    ${lit(session.director_name)},
    ${lit(session.director_role)},
    ((current_date + ${offsetDays}) + time '${startClock}') at time zone 'Asia/Riyadh',
    ((current_date + ${offsetDays}) + time '${endClock}') at time zone 'Asia/Riyadh',
    'Asia/Riyadh',
    ${lit(session.provider)}::public.stream_provider,
    ${lit(session.stream_url)},
    ${lit(session.replay_url)},
    ${session.capacity},
    ${lit(session.status)}::public.session_state
  )`;
    })
    .join(',\n');

  return `-- --------------------------------------------------------- review calendar --
insert into public.review_sessions (
  id, cohort_id, sprint_id, title, agenda,
  director_name, director_role, starts_at, ends_at, timezone,
  provider, stream_url, replay_url, capacity, status
)
values
${rows}
on conflict (id) do update
  set title = excluded.title,
      agenda = excluded.agenda,
      director_name = excluded.director_name,
      director_role = excluded.director_role,
      starts_at = excluded.starts_at,
      ends_at = excluded.ends_at,
      provider = excluded.provider,
      replay_url = excluded.replay_url,
      capacity = excluded.capacity,
      status = excluded.status;

`;
}

/* -------------------------------------------------------------------------- */
/* Main                                                                       */
/* -------------------------------------------------------------------------- */

const { curriculum, shocks } = await loadCurriculum();

// Inlined rather than imported: `billing.ts` is a client module ('use client'
// plus IndexedDB), so it cannot be loaded here. The catalogue is small and the
// checkout route holds the authoritative copy anyway.
const PLANS = [
  {
    slug: 'free',
    title: 'التجربة',
    tagline: 'لتعرف إن كان هذا يناسبك — لا بطاقة، لا التزام.',
    price_minor: 0,
    interval: null,
    monthly_credits: 0,
    activation_bonus: 0,
    features: [
      'مهمة الستين ثانية كاملة',
      'أول تحدٍّ مجاني بالكامل: البريف، الشرح، التسليم، ونقد المدير الفني',
      'دراسة حالة واحدة قابلة للمشاركة',
    ],
    is_default: true,
  },
  {
    slug: 'monthly',
    title: 'الاشتراك الشهري',
    tagline: 'مسار كامل كل شهر، مع نقد مباشر على كل تسليم.',
    price_minor: 19900,
    interval: 'month',
    monthly_credits: 1400,
    activation_bonus: 0,
    features: [
      '1400 كريدت في بداية كل شهر',
      'يكفي مسارًا كاملًا من أربعة عشر تحديًا',
      'نقد مكتوب من ماجد أحمد على كل تسليم',
      'جلسات النقد المباشر وإعاداتها',
      'الرصيد غير المستخدم يُرحّل — لا ينتهي في آخر الشهر',
    ],
    is_default: false,
  },
  {
    slug: 'annual',
    title: 'الاشتراك السنوي',
    tagline: 'المسارات الثلاثة كلها، وشهران على حسابنا.',
    price_minor: 199000,
    interval: 'year',
    monthly_credits: 1400,
    activation_bonus: 2000,
    features: [
      '1400 كريدت شهريًا لمدة سنة',
      '٢٠٠٠ كريدت مكافأة فورية عند التفعيل',
      'يغطي المسارات الثلاثة كاملة',
      'أولوية في ترتيب قائمة المراجعة',
      'شهران مجانًا مقابل الشهري',
    ],
    is_default: false,
  },
];

const PACKS = [
  { slug: 'starter', title: 'حزمة البداية', credits: 400, price_minor: 9900, best_value: false },
  { slug: 'studio', title: 'حزمة الاستوديو', credits: 1000, price_minor: 19900, best_value: true },
  { slug: 'agency', title: 'حزمة الوكالة', credits: 2600, price_minor: 44900, best_value: false },
];

const sql = [
  header(
    curriculum.ART_DIRECTOR,
    curriculum.SPRINTS.length,
    curriculum.DAYS.length,
    curriculum.TASKS.length,
  ),
  emitCohort(curriculum),
  emitPlans(PLANS, PACKS),
  emitSprints(curriculum.SPRINTS),
  emitDays(curriculum.DAYS),
  emitTasks(curriculum.TASKS, '--------------------------------------------- challenges (42) --'),
  emitTasks(
    shocks.SHOCK_TASKS.map((task) => ({ ...task, sprint_day_id: null })),
    '---------------------------------- onboarding tasters (free) --',
  ),
  emitSolutions(shocks),
  emitSessions(curriculum.SESSIONS),
  'commit;\n',
].join('');

await writeFile(OUT, sql);

console.log(
  `[seed] wrote ${OUT}\n` +
    `       ${curriculum.SPRINTS.length} tracks · ${curriculum.DAYS.length} days · ` +
    `${curriculum.TASKS.length} challenges · ${shocks.SHOCK_TASKS.length} tasters · ` +
    `${PLANS.length} plans · ${PACKS.length} packs · ${curriculum.SESSIONS.length} sessions`,
);

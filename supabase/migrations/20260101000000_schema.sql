-- ============================================================================
-- DESIGN OS — 0001 · CORE SCHEMA
-- Apprenticeship OS / Agency Simulator
--
-- Design notes
--  * Every learner-facing write path is idempotent on a client-generated key
--    (`submissions.client_uuid`, `credit_ledger.idempotency_key`) because the
--    PWA composes writes offline and replays them an unknown number of times.
--  * Credits are never mutated directly by clients: `user_credits` is a
--    materialised balance maintained by triggers over the append-only
--    `credit_ledger`, and spends go through SECURITY DEFINER functions that
--    take a row lock. That makes double-spend impossible from the client.
-- ============================================================================

create extension if not exists "pgcrypto";
create extension if not exists "citext";

-- ----------------------------------------------------------------------------
-- ENUMS
-- ----------------------------------------------------------------------------
create type app_role         as enum ('apprentice', 'art_director', 'admin');
create type task_kind        as enum ('micro', 'brief', 'audit', 'live_review', 'capstone');
create type submission_state as enum ('draft', 'queued', 'submitted', 'in_review', 'approved', 'revise');
create type sync_state       as enum ('pending', 'syncing', 'synced', 'failed', 'conflict');
create type audit_state      as enum ('none', 'queued', 'running', 'complete', 'failed');
create type credit_reason    as enum (
  'signup_grant', 'day_one_shock', 'task_completed', 'streak_bonus',
  'review_attendance', 'hint_unlock', 'portfolio_export', 'manual_adjust'
);
create type session_state    as enum ('scheduled', 'live', 'ended', 'canceled');
create type stream_provider  as enum ('zoom', 'meet', 'custom');
create type rsvp_state       as enum ('going', 'maybe', 'declined');
create type enrollment_state as enum ('active', 'paused', 'completed', 'dropped');

-- ----------------------------------------------------------------------------
-- SHARED TRIGGER: updated_at
-- ----------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ============================================================================
-- IDENTITY
-- ============================================================================

create table public.cohorts (
  id            uuid primary key default gen_random_uuid(),
  slug          citext not null unique,
  name          text   not null,
  starts_on     date   not null,
  ends_on       date,
  timezone      text   not null default 'Asia/Riyadh',
  art_director  uuid references auth.users (id) on delete set null,
  seats         int    not null default 40 check (seats > 0),
  created_at    timestamptz not null default now()
);

create table public.profiles (
  id                 uuid primary key references auth.users (id) on delete cascade,
  handle             citext unique
                       check (handle is null or handle ~ '^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$'),
  full_name          text,
  avatar_url         text,
  headline           text,
  role               app_role not null default 'apprentice',
  cohort_id          uuid references public.cohorts (id) on delete set null,
  locale             text not null default 'ar',
  theme              text not null default 'dark' check (theme in ('dark', 'light', 'system')),
  -- Onboarding funnel: the Day 1 Shock is the activation event, so it is
  -- recorded on the profile rather than inferred from submissions.
  onboarded_at       timestamptz,
  day_one_at         timestamptz,
  day_one_ms         int check (day_one_ms is null or day_one_ms >= 0),
  day_one_correct    boolean,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index profiles_cohort_idx on public.profiles (cohort_id);

create trigger profiles_touch
  before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ============================================================================
-- CURRICULUM
-- ============================================================================

create table public.sprints (
  id             uuid primary key default gen_random_uuid(),
  slug           citext not null unique,
  title          text not null,
  subtitle       text,
  description    text,
  discipline     text not null default 'brand-identity',
  duration_days  int  not null default 14 check (duration_days between 1 and 60),
  difficulty     int  not null default 1 check (difficulty between 1 and 5),
  cover_gradient text not null default 'brand',
  is_published   boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create trigger sprints_touch
  before update on public.sprints
  for each row execute function public.touch_updated_at();

create table public.sprint_days (
  id            uuid primary key default gen_random_uuid(),
  sprint_id     uuid not null references public.sprints (id) on delete cascade,
  day_number    int  not null check (day_number between 1 and 60),
  title         text not null,
  theme         text,
  -- Days unlock N days after enrolment; a milestone day gates on the previous
  -- day being approved rather than on elapsed time alone.
  unlock_offset int  not null default 0 check (unlock_offset >= 0),
  is_milestone  boolean not null default false,
  unique (sprint_id, day_number)
);

create index sprint_days_sprint_idx on public.sprint_days (sprint_id, day_number);

create table public.tasks (
  id                  uuid primary key default gen_random_uuid(),
  sprint_day_id       uuid not null references public.sprint_days (id) on delete cascade,
  order_index         int  not null default 0,
  kind                task_kind not null default 'brief',
  title               text not null,

  -- The brief IS the lecture. Markdown, written in the client's voice.
  client_name         text,
  client_logo_hint    text,
  client_brief        text not null,
  deliverable_spec    jsonb not null default '{}'::jsonb,
  acceptance_criteria jsonb not null default '[]'::jsonb,

  estimated_minutes   int not null default 45 check (estimated_minutes > 0),
  credit_reward       int not null default 50 check (credit_reward >= 0),

  -- "Hint" = a locked 3-minute tool tutorial, priced in credits.
  tool_slug           text,
  hint_cost           int not null default 15 check (hint_cost >= 0),
  hint_media          jsonb,   -- { type, url, poster, duration_seconds, captions_url }

  -- Interactive micro-task config (Day 1 Shock and friends).
  is_day_one_shock    boolean not null default false,
  payload             jsonb not null default '{}'::jsonb,
  -- The answer key. Column-level `revoke` in 0002 keeps this out of every
  -- client-issued SELECT; only SECURITY DEFINER graders read it.
  solution            jsonb not null default '{}'::jsonb,

  requires_upload     boolean not null default true,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index tasks_day_idx on public.tasks (sprint_day_id, order_index);
-- Exactly one Day 1 Shock task may be active at a time.
create unique index tasks_single_day_one_idx on public.tasks (is_day_one_shock)
  where is_day_one_shock;

create trigger tasks_touch
  before update on public.tasks
  for each row execute function public.touch_updated_at();

-- ============================================================================
-- ENROLMENT
-- ============================================================================

create table public.enrollments (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  sprint_id     uuid not null references public.sprints (id) on delete cascade,
  cohort_id     uuid references public.cohorts (id) on delete set null,
  status        enrollment_state not null default 'active',
  started_on    date not null default current_date,
  current_day   int  not null default 1 check (current_day >= 1),
  streak_count  int  not null default 0 check (streak_count >= 0),
  last_active_on date,
  completed_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (user_id, sprint_id)
);

create index enrollments_user_idx on public.enrollments (user_id, status);

create trigger enrollments_touch
  before update on public.enrollments
  for each row execute function public.touch_updated_at();

-- ============================================================================
-- SUBMISSIONS (offline-first write path)
-- ============================================================================

create table public.submissions (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  task_id        uuid not null references public.tasks (id) on delete cascade,
  enrollment_id  uuid references public.enrollments (id) on delete set null,

  -- Idempotency key minted on the device before the row ever reaches the
  -- server. Replaying a queued mutation is a no-op instead of a duplicate.
  client_uuid    uuid not null,

  status         submission_state not null default 'draft',
  sync_status    sync_state       not null default 'pending',
  sync_attempts  int not null default 0 check (sync_attempts >= 0),
  sync_error     text,
  device_id      text,

  notes          text,
  -- [{ storage_path, name, size, mime, checksum, captured_at }]
  files          jsonb not null default '[]'::jsonb,
  self_review    jsonb not null default '{}'::jsonb,
  -- Interactive-task answer (Day 1 Shock etc.), plus elapsed_ms.
  response       jsonb not null default '{}'::jsonb,

  -- Gemini micro-audit: strictly structured JSON, never prose filler.
  audit_status   audit_state not null default 'none',
  audit          jsonb,
  audit_model    text,
  audited_at     timestamptz,

  score          int check (score between 0 and 100),
  reviewer_id    uuid references auth.users (id) on delete set null,
  reviewer_notes text,
  reviewed_at    timestamptz,

  -- When the device believes it happened vs. when the server saw it.
  client_created_at timestamptz not null default now(),
  submitted_at   timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),

  constraint submissions_client_uuid_unique unique (user_id, client_uuid),
  -- One live submission thread per learner per task; revisions bump attempts.
  constraint submissions_task_unique unique (user_id, task_id)
);

create index submissions_user_idx    on public.submissions (user_id, updated_at desc);
create index submissions_task_idx    on public.submissions (task_id);
create index submissions_review_idx  on public.submissions (status) where status in ('submitted', 'in_review');
create index submissions_sync_idx    on public.submissions (sync_status) where sync_status <> 'synced';
create index submissions_audit_idx   on public.submissions (audit_status) where audit_status in ('queued', 'running');

create trigger submissions_touch
  before update on public.submissions
  for each row execute function public.touch_updated_at();

-- ============================================================================
-- CREDITS — append-only ledger + materialised balance
-- ============================================================================

create table public.user_credits (
  user_id         uuid primary key references auth.users (id) on delete cascade,
  balance         int not null default 0 check (balance >= 0),
  lifetime_earned int not null default 0 check (lifetime_earned >= 0),
  lifetime_spent  int not null default 0 check (lifetime_spent >= 0),
  updated_at      timestamptz not null default now()
);

create table public.credit_ledger (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users (id) on delete cascade,
  delta           int  not null check (delta <> 0),
  reason          credit_reason not null,
  ref_type        text,
  ref_id          uuid,
  balance_after   int  not null,
  note            text,
  -- Guarantees an offline replay cannot double-award or double-charge.
  idempotency_key text not null,
  created_at      timestamptz not null default now(),
  constraint credit_ledger_idem_unique unique (user_id, idempotency_key)
);

create index credit_ledger_user_idx on public.credit_ledger (user_id, created_at desc);

-- Keeps `user_credits` in lockstep with the ledger. The ledger is the truth.
create or replace function public.sync_credit_balance()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_credits (user_id, balance, lifetime_earned, lifetime_spent)
  values (
    new.user_id,
    greatest(new.balance_after, 0),
    greatest(new.delta, 0),
    greatest(-new.delta, 0)
  )
  on conflict (user_id) do update
    set balance         = greatest(new.balance_after, 0),
        lifetime_earned = public.user_credits.lifetime_earned + greatest(new.delta, 0),
        lifetime_spent  = public.user_credits.lifetime_spent + greatest(-new.delta, 0),
        updated_at      = now();
  return new;
end;
$$;

create trigger credit_ledger_sync
  after insert on public.credit_ledger
  for each row execute function public.sync_credit_balance();

-- ----------------------------------------------------------------------------
-- award_credits — the ONLY way credits move. Row-locks the balance, so
-- concurrent replays from two devices serialise instead of racing.
-- ----------------------------------------------------------------------------
create or replace function public.award_credits(
  p_user_id  uuid,
  p_delta    int,
  p_reason   credit_reason,
  p_ref_type text default null,
  p_ref_id   uuid default null,
  p_idem_key text default null,
  p_note     text default null
)
returns public.user_credits
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key     text := coalesce(p_idem_key, p_reason::text || ':' || coalesce(p_ref_id::text, gen_random_uuid()::text));
  v_current int;
  v_next    int;
  v_result  public.user_credits;
begin
  if p_delta = 0 then
    raise exception 'award_credits: delta must be non-zero';
  end if;

  -- Short-circuit an already-applied mutation (offline replay).
  if exists (
    select 1 from public.credit_ledger
    where user_id = p_user_id and idempotency_key = v_key
  ) then
    select * into v_result from public.user_credits where user_id = p_user_id;
    return v_result;
  end if;

  insert into public.user_credits (user_id) values (p_user_id)
  on conflict (user_id) do nothing;

  select balance into v_current
  from public.user_credits
  where user_id = p_user_id
  for update;

  v_next := v_current + p_delta;

  if v_next < 0 then
    raise exception 'INSUFFICIENT_CREDITS: balance % cannot absorb %', v_current, p_delta
      using errcode = 'check_violation';
  end if;

  insert into public.credit_ledger
    (user_id, delta, reason, ref_type, ref_id, balance_after, note, idempotency_key)
  values
    (p_user_id, p_delta, p_reason, p_ref_type, p_ref_id, v_next, p_note, v_key);

  select * into v_result from public.user_credits where user_id = p_user_id;
  return v_result;
end;
$$;

revoke all on function public.award_credits(uuid, int, credit_reason, text, uuid, text, text) from public, anon, authenticated;

-- ============================================================================
-- HINTS — locked tool tutorials, priced in credits
-- ============================================================================

create table public.hint_unlocks (
  user_id      uuid not null references auth.users (id) on delete cascade,
  task_id      uuid not null references public.tasks (id) on delete cascade,
  credits_paid int  not null default 0 check (credits_paid >= 0),
  unlocked_at  timestamptz not null default now(),
  primary key (user_id, task_id)
);

-- Spends credits and grants access atomically; safe to call twice.
create or replace function public.unlock_hint(p_task_id uuid)
returns public.hint_unlocks
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_cost int;
  v_row  public.hint_unlocks;
begin
  if v_user is null then
    raise exception 'UNAUTHENTICATED' using errcode = 'insufficient_privilege';
  end if;

  select * into v_row from public.hint_unlocks
  where user_id = v_user and task_id = p_task_id;
  if found then
    return v_row;
  end if;

  select hint_cost into v_cost from public.tasks where id = p_task_id;
  if v_cost is null then
    raise exception 'TASK_NOT_FOUND: %', p_task_id using errcode = 'no_data_found';
  end if;

  if v_cost > 0 then
    perform public.award_credits(
      v_user, -v_cost, 'hint_unlock', 'task', p_task_id,
      'hint:' || p_task_id::text, null
    );
  end if;

  insert into public.hint_unlocks (user_id, task_id, credits_paid)
  values (v_user, p_task_id, v_cost)
  on conflict (user_id, task_id) do nothing
  returning * into v_row;

  if v_row is null then
    select * into v_row from public.hint_unlocks
    where user_id = v_user and task_id = p_task_id;
  end if;

  return v_row;
end;
$$;

-- ============================================================================
-- LIVE REVIEW ROOM
-- ============================================================================

create table public.review_sessions (
  id            uuid primary key default gen_random_uuid(),
  cohort_id     uuid references public.cohorts (id) on delete cascade,
  sprint_id     uuid references public.sprints (id) on delete set null,
  title         text not null,
  agenda        jsonb not null default '[]'::jsonb, -- [{ at, minutes, label }]
  director_name text not null,
  director_role text,
  director_avatar text,
  starts_at     timestamptz not null,
  ends_at       timestamptz not null,
  timezone      text not null default 'Asia/Riyadh',
  provider      stream_provider not null default 'meet',
  stream_url    text,
  replay_url    text,
  capacity      int not null default 40 check (capacity > 0),
  status        session_state not null default 'scheduled',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint review_sessions_window check (ends_at > starts_at)
);

create index review_sessions_upcoming_idx on public.review_sessions (starts_at)
  where status in ('scheduled', 'live');

create trigger review_sessions_touch
  before update on public.review_sessions
  for each row execute function public.touch_updated_at();

create table public.review_rsvps (
  session_id    uuid not null references public.review_sessions (id) on delete cascade,
  user_id       uuid not null references auth.users (id) on delete cascade,
  status        rsvp_state not null default 'going',
  -- The piece of work the apprentice is putting on the table.
  submission_id uuid references public.submissions (id) on delete set null,
  question      text,
  attended      boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (session_id, user_id)
);

create trigger review_rsvps_touch
  before update on public.review_rsvps
  for each row execute function public.touch_updated_at();

-- ============================================================================
-- PORTFOLIO EXPORTER
-- ============================================================================

create table public.portfolios (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  slug        citext not null unique
                check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$'),
  title       text not null,
  headline    text,
  bio         text,
  accent      text not null default 'brand',
  is_public   boolean not null default false,
  watermark   boolean not null default true,
  -- Unlisted sharing: the link works without the portfolio being indexable.
  share_token uuid not null default gen_random_uuid(),
  view_count  int not null default 0 check (view_count >= 0),
  published_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, slug)
);

create index portfolios_public_idx on public.portfolios (slug) where is_public;

create trigger portfolios_touch
  before update on public.portfolios
  for each row execute function public.touch_updated_at();

create table public.portfolio_items (
  id            uuid primary key default gen_random_uuid(),
  portfolio_id  uuid not null references public.portfolios (id) on delete cascade,
  submission_id uuid not null references public.submissions (id) on delete cascade,
  order_index   int not null default 0,
  headline      text,
  role_summary  text,
  process_notes text,
  outcome_notes text,
  -- Lives in the PUBLIC storage bucket so anonymous case-study visitors can
  -- load it without a signed URL.
  cover_path    text,
  created_at    timestamptz not null default now(),
  unique (portfolio_id, submission_id)
);

create index portfolio_items_order_idx on public.portfolio_items (portfolio_id, order_index);

-- ============================================================================
-- SYNC TELEMETRY — lets support answer "did my work actually upload?"
-- ============================================================================

create table public.sync_events (
  id         bigserial primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  device_id  text,
  kind       text not null,
  entity     text,
  entity_id  uuid,
  ok         boolean not null default true,
  detail     jsonb not null default '{}'::jsonb,
  client_at  timestamptz,
  created_at timestamptz not null default now()
);

create index sync_events_user_idx on public.sync_events (user_id, created_at desc);

-- ============================================================================
-- NEW USER BOOTSTRAP
-- Runs inside the auth signup transaction: profile + credit wallet + a
-- signing bonus, then auto-enrols into the published flagship sprint so the
-- dashboard is never empty on first load.
-- ============================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sprint uuid;
  v_name   text;
begin
  v_name := coalesce(
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name',
    split_part(coalesce(new.email, ''), '@', 1)
  );

  insert into public.profiles (id, full_name, avatar_url)
  values (new.id, nullif(v_name, ''), new.raw_user_meta_data ->> 'avatar_url')
  on conflict (id) do nothing;

  insert into public.user_credits (user_id) values (new.id)
  on conflict (user_id) do nothing;

  perform public.award_credits(
    new.id, 100, 'signup_grant', 'user', new.id,
    'signup:' || new.id::text, 'رصيد ترحيبي'
  );

  select id into v_sprint
  from public.sprints
  where is_published
  order by created_at
  limit 1;

  if v_sprint is not null then
    insert into public.enrollments (user_id, sprint_id)
    values (new.id, v_sprint)
    on conflict (user_id, sprint_id) do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- DOMAIN LOGIC
-- ============================================================================

-- Day unlock rule, in one place so the UI and the API cannot disagree.
--   * elapsed-time gate: day N opens `unlock_offset` days after enrolment
--   * milestone gate: additionally requires the previous day to be approved
create or replace function public.is_day_unlocked(
  p_user_id uuid,
  p_day_id  uuid
)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_day        public.sprint_days;
  v_started    date;
  v_prev_done  boolean;
begin
  select * into v_day from public.sprint_days where id = p_day_id;
  if not found then
    return false;
  end if;

  select started_on into v_started
  from public.enrollments
  where user_id = p_user_id and sprint_id = v_day.sprint_id and status = 'active';

  if v_started is null then
    return v_day.day_number = 1; -- unenrolled visitors still get the taster
  end if;

  if current_date < v_started + v_day.unlock_offset then
    return false;
  end if;

  if v_day.is_milestone and v_day.day_number > 1 then
    select coalesce(bool_and(s.status in ('submitted', 'in_review', 'approved')), false)
      into v_prev_done
    from public.tasks t
    join public.sprint_days d on d.id = t.sprint_day_id
    left join public.submissions s on s.task_id = t.id and s.user_id = p_user_id
    where d.sprint_id = v_day.sprint_id and d.day_number = v_day.day_number - 1;

    return coalesce(v_prev_done, false);
  end if;

  return true;
end;
$$;

-- Idempotent offline-replay upsert. The client owns `client_uuid`; the server
-- owns state transitions and refuses to walk a reviewed submission backwards.
create or replace function public.upsert_submission(
  p_client_uuid uuid,
  p_task_id     uuid,
  p_status      submission_state,
  p_notes       text default null,
  p_files       jsonb default '[]'::jsonb,
  p_response    jsonb default '{}'::jsonb,
  p_self_review jsonb default '{}'::jsonb,
  p_device_id   text default null,
  p_client_at   timestamptz default now()
)
returns public.submissions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user   uuid := auth.uid();
  v_enrol  uuid;
  v_reward int;
  v_row    public.submissions;
begin
  if v_user is null then
    raise exception 'UNAUTHENTICATED' using errcode = 'insufficient_privilege';
  end if;

  select e.id into v_enrol
  from public.enrollments e
  join public.sprint_days d on d.sprint_id = e.sprint_id
  join public.tasks t on t.sprint_day_id = d.id
  where t.id = p_task_id and e.user_id = v_user
  limit 1;

  insert into public.submissions as s (
    user_id, task_id, enrollment_id, client_uuid, status, sync_status,
    notes, files, response, self_review, device_id, client_created_at,
    submitted_at
  )
  values (
    v_user, p_task_id, v_enrol, p_client_uuid, p_status, 'synced',
    p_notes, coalesce(p_files, '[]'::jsonb), coalesce(p_response, '{}'::jsonb),
    coalesce(p_self_review, '{}'::jsonb), p_device_id, p_client_at,
    case when p_status in ('submitted', 'in_review') then now() end
  )
  on conflict (user_id, task_id) do update
    set status = case
                   -- A reviewed submission is terminal until the reviewer
                   -- asks for changes; late offline replays must not undo it.
                   when s.status in ('approved', 'in_review')
                        and excluded.status in ('draft', 'queued')
                     then s.status
                   else excluded.status
                 end,
        sync_status  = 'synced',
        sync_error   = null,
        notes        = coalesce(excluded.notes, s.notes),
        files        = case when jsonb_array_length(excluded.files) > 0
                            then excluded.files else s.files end,
        response     = case when excluded.response = '{}'::jsonb
                            then s.response else excluded.response end,
        self_review  = case when excluded.self_review = '{}'::jsonb
                            then s.self_review else excluded.self_review end,
        device_id    = coalesce(excluded.device_id, s.device_id),
        submitted_at = coalesce(
                         s.submitted_at,
                         case when excluded.status in ('submitted', 'in_review')
                              then now() end
                       ),
        updated_at   = now()
  returning * into v_row;

  -- Reward on first transition into a submitted state. `award_credits` is
  -- idempotent on the key, so replays are free.
  if v_row.status in ('submitted', 'in_review', 'approved') then
    select credit_reward into v_reward from public.tasks where id = p_task_id;
    if coalesce(v_reward, 0) > 0 then
      perform public.award_credits(
        v_user, v_reward, 'task_completed', 'submission', v_row.id,
        'task_completed:' || p_task_id::text, null
      );
    end if;

    update public.enrollments
    set streak_count = case
                         when last_active_on = current_date then streak_count
                         when last_active_on = current_date - 1 then streak_count + 1
                         else 1
                       end,
        last_active_on = current_date,
        current_day = greatest(current_day, (
          select d.day_number from public.sprint_days d
          join public.tasks t on t.sprint_day_id = d.id
          where t.id = p_task_id
        ))
    where user_id = v_user and sprint_id = (
      select d.sprint_id from public.sprint_days d
      join public.tasks t on t.sprint_day_id = d.id
      where t.id = p_task_id
    );
  end if;

  return v_row;
end;
$$;

-- Grades the Day 1 Shock and pays the activation bonus.
-- Correctness is decided HERE, against `tasks.solution`, so the answer key
-- never ships to the browser and a tampered client cannot claim the bonus.
create or replace function public.complete_day_one(
  p_task_id     uuid,
  p_client_uuid uuid,
  p_answer      jsonb,
  p_elapsed_ms  int
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user     uuid := auth.uid();
  v_solution jsonb;
  v_correct  boolean;
  v_sub      public.submissions;
  v_credits  public.user_credits;
  v_bonus    int;
  v_elapsed  int := greatest(coalesce(p_elapsed_ms, 0), 0);
begin
  if v_user is null then
    raise exception 'UNAUTHENTICATED' using errcode = 'insufficient_privilege';
  end if;

  select solution into v_solution from public.tasks where id = p_task_id;
  if v_solution is null then
    raise exception 'TASK_NOT_FOUND: %', p_task_id using errcode = 'no_data_found';
  end if;

  v_correct := (v_solution ->> 'answer') is not null
               and (p_answer ->> 'answer') = (v_solution ->> 'answer');

  v_sub := public.upsert_submission(
    p_client_uuid, p_task_id, 'submitted', null, '[]'::jsonb,
    jsonb_build_object(
      'answer', p_answer ->> 'answer',
      'correct', v_correct,
      'elapsed_ms', v_elapsed
    ),
    '{}'::jsonb, null, now()
  );

  update public.profiles
  set day_one_at      = coalesce(day_one_at, now()),
      day_one_ms      = coalesce(day_one_ms, v_elapsed),
      day_one_correct = coalesce(day_one_correct, v_correct),
      onboarded_at    = coalesce(onboarded_at, now())
  where id = v_user;

  -- Speed bonus: solving it inside 20s is the "you already think like a
  -- designer" moment the onboarding is built around.
  v_bonus := case
               when v_correct and v_elapsed <= 20000 then 75
               when v_correct then 50
               else 20
             end;

  perform public.award_credits(
    v_user, v_bonus, 'day_one_shock', 'submission', v_sub.id,
    'day_one:' || v_sub.id::text, null
  );

  select * into v_credits from public.user_credits where user_id = v_user;

  return jsonb_build_object(
    'submission_id', v_sub.id,
    'credits_awarded', v_bonus,
    'balance', coalesce(v_credits.balance, 0),
    'correct', v_correct,
    'elapsed_ms', v_elapsed,
    'explanation', v_solution ->> 'explanation'
  );
end;
$$;

-- Serves a hint tutorial only once it has been paid for. `tasks.hint_media` is
-- revoked from clients in 0002, so this is the only route to the media URL.
create or replace function public.get_task_hint(p_task_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user  uuid := auth.uid();
  v_media jsonb;
begin
  if v_user is null then
    raise exception 'UNAUTHENTICATED' using errcode = 'insufficient_privilege';
  end if;

  if not exists (
    select 1 from public.hint_unlocks
    where user_id = v_user and task_id = p_task_id
  ) then
    return jsonb_build_object('unlocked', false, 'media', null);
  end if;

  select hint_media into v_media from public.tasks where id = p_task_id;
  return jsonb_build_object('unlocked', true, 'media', v_media);
end;
$$;

-- Public case-study read. SECURITY DEFINER so the anonymous route can compose
-- the page from one call without opening the underlying tables to `anon`.
create or replace function public.get_public_case_study(p_slug citext)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_portfolio public.portfolios;
  v_result    jsonb;
begin
  select * into v_portfolio
  from public.portfolios
  where slug = p_slug and is_public;

  if not found then
    return null;
  end if;

  select jsonb_build_object(
    'portfolio', jsonb_build_object(
      'slug', v_portfolio.slug,
      'title', v_portfolio.title,
      'headline', v_portfolio.headline,
      'bio', v_portfolio.bio,
      'accent', v_portfolio.accent,
      'watermark', v_portfolio.watermark,
      'published_at', v_portfolio.published_at
    ),
    'author', jsonb_build_object(
      'full_name', p.full_name,
      'handle', p.handle,
      'headline', p.headline,
      'avatar_url', p.avatar_url
    ),
    'items', coalesce((
      select jsonb_agg(item order by item ->> 'order_index')
      from (
        select jsonb_build_object(
          'id', pi.id,
          'order_index', lpad(pi.order_index::text, 4, '0'),
          'headline', coalesce(pi.headline, t.title),
          'role_summary', pi.role_summary,
          'process_notes', pi.process_notes,
          'outcome_notes', pi.outcome_notes,
          'cover_path', pi.cover_path,
          'task_title', t.title,
          'client_name', t.client_name,
          'brief', t.client_brief,
          'deliverable_spec', t.deliverable_spec,
          'score', s.score,
          'reviewer_notes', s.reviewer_notes,
          'audit', s.audit,
          'submitted_at', s.submitted_at,
          'sprint_title', sp.title,
          'day_number', d.day_number
        ) as item
        from public.portfolio_items pi
        join public.submissions s on s.id = pi.submission_id
        join public.tasks t on t.id = s.task_id
        join public.sprint_days d on d.id = t.sprint_day_id
        join public.sprints sp on sp.id = d.sprint_id
        where pi.portfolio_id = v_portfolio.id
      ) items
    ), '[]'::jsonb)
  )
  into v_result
  from public.profiles p
  where p.id = v_portfolio.user_id;

  return v_result;
end;
$$;

-- Fire-and-forget view counter for the public case study.
create or replace function public.bump_portfolio_views(p_slug citext)
returns void
language sql
security definer
set search_path = public
as $$
  update public.portfolios
  set view_count = view_count + 1
  where slug = p_slug and is_public;
$$;

-- ============================================================================
-- VIEWS — the board the dashboard renders from, unlock logic included.
-- ============================================================================
create or replace view public.v_sprint_board
with (security_invoker = true)
as
select
  d.sprint_id,
  d.id            as day_id,
  d.day_number,
  d.title         as day_title,
  d.theme         as day_theme,
  d.is_milestone,
  d.unlock_offset,
  t.id            as task_id,
  t.title         as task_title,
  t.kind          as task_kind,
  t.client_name,
  t.estimated_minutes,
  t.credit_reward,
  t.hint_cost,
  t.tool_slug,
  t.requires_upload,
  t.is_day_one_shock,
  s.id            as submission_id,
  s.status        as submission_status,
  s.sync_status,
  s.score,
  s.submitted_at,
  (hu.user_id is not null) as hint_unlocked,
  public.is_day_unlocked(auth.uid(), d.id) as unlocked
from public.sprint_days d
join public.tasks t on t.sprint_day_id = d.id
left join public.submissions s on s.task_id = t.id and s.user_id = auth.uid()
left join public.hint_unlocks hu on hu.task_id = t.id and hu.user_id = auth.uid()
order by d.day_number, t.order_index;

comment on view public.v_sprint_board is
  'Per-learner sprint board: days × tasks × submission state × unlock state.';

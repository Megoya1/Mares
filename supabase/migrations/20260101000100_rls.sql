-- ============================================================================
-- DESIGN OS — 0002 · ROW LEVEL SECURITY, COLUMN GRANTS, STORAGE
--
-- Posture: deny by default. Every table has RLS enabled with no permissive
-- fallback policy. Curriculum content is readable by authenticated learners;
-- learner data is readable only by its owner and by the art director of that
-- learner's cohort. Answer keys and paid media are additionally protected by
-- column-level GRANTs, because RLS is row-level and cannot hide a column.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Role helpers. STABLE + SECURITY DEFINER so policies can call them without
-- recursing into the very table being filtered.
-- ----------------------------------------------------------------------------
create or replace function public.current_role_is(p_role app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = p_role
  );
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('art_director', 'admin')
  );
$$;

-- True when the caller directs the cohort that the target learner belongs to.
create or replace function public.directs_learner(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles learner
    join public.cohorts c on c.id = learner.cohort_id
    where learner.id = p_user_id
      and (c.art_director = auth.uid() or public.current_role_is('admin'))
  );
$$;

grant execute on function public.current_role_is(app_role) to authenticated;
grant execute on function public.is_staff() to authenticated;
grant execute on function public.directs_learner(uuid) to authenticated;

-- ============================================================================
-- ENABLE RLS EVERYWHERE
-- ============================================================================
alter table public.cohorts         enable row level security;
alter table public.profiles        enable row level security;
alter table public.sprints         enable row level security;
alter table public.sprint_days     enable row level security;
alter table public.tasks           enable row level security;
alter table public.enrollments     enable row level security;
alter table public.submissions     enable row level security;
alter table public.user_credits    enable row level security;
alter table public.credit_ledger   enable row level security;
alter table public.hint_reveals    enable row level security;
alter table public.plans           enable row level security;
alter table public.credit_packs    enable row level security;
alter table public.subscriptions   enable row level security;
alter table public.purchases       enable row level security;
alter table public.challenge_unlocks enable row level security;
alter table public.review_sessions enable row level security;
alter table public.review_rsvps    enable row level security;
alter table public.portfolios      enable row level security;
alter table public.portfolio_items enable row level security;
alter table public.sync_events     enable row level security;

-- ============================================================================
-- PROFILES
-- ============================================================================
create policy profiles_select_self on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.directs_learner(id) or public.is_staff());

create policy profiles_insert_self on public.profiles
  for insert to authenticated
  with check (id = auth.uid());

-- `role` and `cohort_id` are revoked from clients below, so a learner can edit
-- their presentation fields but cannot promote themselves.
create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

revoke update on public.profiles from authenticated;
grant update (handle, full_name, avatar_url, headline, bio, city, links, locale, theme)
  on public.profiles to authenticated;

-- ============================================================================
-- COHORTS — readable by members and staff
-- ============================================================================
create policy cohorts_select on public.cohorts
  for select to authenticated
  using (
    public.is_staff()
    or art_director = auth.uid()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.cohort_id = cohorts.id
    )
  );

-- ============================================================================
-- CURRICULUM — published content is readable by any signed-in learner
-- ============================================================================
create policy sprints_select on public.sprints
  for select to authenticated
  using (is_published or public.is_staff());

create policy sprint_days_select on public.sprint_days
  for select to authenticated
  using (
    exists (
      select 1 from public.sprints s
      where s.id = sprint_days.sprint_id
        and (s.is_published or public.is_staff())
    )
  );

create policy tasks_select on public.tasks
  for select to authenticated
  using (
    exists (
      select 1
      from public.sprint_days d
      join public.sprints s on s.id = d.sprint_id
      where d.id = tasks.sprint_day_id
        and (s.is_published or public.is_staff())
    )
  );

-- Column-level lockdown: the answer key and the tutorial media are only
-- reachable through public.complete_day_one() / public.get_task_hint().
--
-- Note that the brief itself is readable before it is bought. That is
-- deliberate: the paywall is on the workspace, not on the existence of the
-- curriculum, and a learner deciding whether to spend credits has to be able to
-- see what they are buying. What they cannot get is the tutorial or the answer.
revoke select on public.tasks from authenticated, anon;
grant select (
  id, sprint_day_id, order_index, kind, title,
  skill_objective, assignment, variants, deliverable,
  client_name, client_logo_hint, client_brief,
  deliverable_spec, acceptance_criteria,
  estimated_minutes, credit_cost, tool_slug,
  is_day_one_shock, payload, requires_upload, created_at, updated_at
) on public.tasks to authenticated;

-- ============================================================================
-- ENROLLMENTS
-- ============================================================================
create policy enrollments_select on public.enrollments
  for select to authenticated
  using (user_id = auth.uid() or public.directs_learner(user_id));

create policy enrollments_insert_self on public.enrollments
  for insert to authenticated
  with check (user_id = auth.uid());

-- Progress counters are advanced by SECURITY DEFINER functions, never by the
-- client, so only presentation-neutral status changes are exposed.
create policy enrollments_update_self on public.enrollments
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

revoke update on public.enrollments from authenticated;
grant update (status) on public.enrollments to authenticated;

-- ============================================================================
-- SUBMISSIONS
-- Learners own their rows. Reviewers (art directors of the learner's cohort)
-- may read them and write review fields only.
-- ============================================================================
create policy submissions_select on public.submissions
  for select to authenticated
  using (user_id = auth.uid() or public.directs_learner(user_id));

create policy submissions_insert_self on public.submissions
  for insert to authenticated
  with check (
    user_id = auth.uid()
    -- Cannot submit into a locked day.
    and public.is_day_unlocked(auth.uid(), (
      select sprint_day_id from public.tasks where id = task_id
    ))
  );

create policy submissions_update_self on public.submissions
  for update to authenticated
  using (
    user_id = auth.uid()
    -- An approved submission is frozen; revisions require 'revise' from staff.
    and status <> 'approved'
  )
  with check (user_id = auth.uid());

create policy submissions_update_reviewer on public.submissions
  for update to authenticated
  using (public.directs_learner(user_id))
  with check (public.directs_learner(user_id));

create policy submissions_delete_own_draft on public.submissions
  for delete to authenticated
  using (user_id = auth.uid() and status in ('draft', 'queued'));

-- Grade, audit and reviewer fields are server/staff territory.
revoke update on public.submissions from authenticated;
grant update (
  status, sync_status, sync_attempts, sync_error, device_id,
  notes, files, self_review, response, submitted_at
) on public.submissions to authenticated;

-- ============================================================================
-- CREDITS — read-only from the client. All movement goes through
-- public.award_credits(), which is not granted to any client role.
-- ============================================================================
create policy user_credits_select_self on public.user_credits
  for select to authenticated
  using (user_id = auth.uid() or public.directs_learner(user_id));

create policy credit_ledger_select_self on public.credit_ledger
  for select to authenticated
  using (user_id = auth.uid() or public.directs_learner(user_id));

revoke insert, update, delete on public.user_credits  from authenticated, anon;
revoke insert, update, delete on public.credit_ledger from authenticated, anon;

-- ============================================================================
-- HINT REVEALS — readable by the owner; written only by public.reveal_hint()
-- ============================================================================
create policy hint_reveals_select_self on public.hint_reveals
  for select to authenticated
  using (user_id = auth.uid() or public.directs_learner(user_id));

revoke insert, update, delete on public.hint_reveals from authenticated, anon;

-- ============================================================================
-- BILLING
--
-- The shape of this section follows one rule: a client may READ what it owns
-- and may never WRITE anything that moves money. Every insert and update below
-- is revoked, which leaves `unlock_challenge` and `settle_purchase` — both
-- SECURITY DEFINER — as the only ways a balance can change.
-- ============================================================================

-- The catalogue is public: the pricing page has to render before sign-in.
create policy plans_select on public.plans
  for select to authenticated, anon using (true);
create policy credit_packs_select on public.credit_packs
  for select to authenticated, anon using (true);

revoke insert, update, delete on public.plans        from authenticated, anon;
revoke insert, update, delete on public.credit_packs from authenticated, anon;

-- A learner sees their own subscription. Staff see the ones they direct, which
-- is what makes "who is actually paying" answerable on the admin roster.
create policy subscriptions_select_self on public.subscriptions
  for select to authenticated
  using (user_id = auth.uid() or public.directs_learner(user_id));

-- The single writable field, and the only billing decision that is genuinely
-- the learner's: whether it renews. Plan, period and status belong to the
-- gateway callback, and granting them here would let a browser extend its own
-- subscription.
create policy subscriptions_update_self on public.subscriptions
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

revoke insert, delete, update on public.subscriptions from authenticated, anon;
grant update (cancel_at_period_end) on public.subscriptions to authenticated;

-- Receipts are read-only to everyone but the service role. A client that could
-- insert a `paid` purchase could grant itself credits.
create policy purchases_select_self on public.purchases
  for select to authenticated
  using (user_id = auth.uid() or public.directs_learner(user_id));

revoke insert, update, delete on public.purchases from authenticated, anon;

-- What has been bought. Written only by public.unlock_challenge(), which
-- re-reads the price from `tasks` and debits under a row lock.
create policy challenge_unlocks_select_self on public.challenge_unlocks
  for select to authenticated
  using (user_id = auth.uid() or public.directs_learner(user_id));

revoke insert, update, delete on public.challenge_unlocks from authenticated, anon;

-- ============================================================================
-- LIVE REVIEW ROOM
-- ============================================================================
create policy review_sessions_select on public.review_sessions
  for select to authenticated
  using (
    public.is_staff()
    or cohort_id is null                       -- open/all-cohort masterclass
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.cohort_id = review_sessions.cohort_id
    )
  );

create policy review_rsvps_select on public.review_rsvps
  for select to authenticated
  using (
    user_id = auth.uid()
    or public.is_staff()
    or exists (
      select 1 from public.review_sessions rs
      join public.profiles p on p.cohort_id = rs.cohort_id
      where rs.id = review_rsvps.session_id and p.id = auth.uid()
    )
  );

create policy review_rsvps_write_self on public.review_rsvps
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and (submission_id is null or exists (
      select 1 from public.submissions s
      where s.id = submission_id and s.user_id = auth.uid()
    ))
  );

create policy review_rsvps_update_self on public.review_rsvps
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy review_rsvps_delete_self on public.review_rsvps
  for delete to authenticated
  using (user_id = auth.uid());

revoke update on public.review_rsvps from authenticated;
grant update (status, submission_id, question) on public.review_rsvps to authenticated;

-- ============================================================================
-- PORTFOLIO
-- Anonymous reads are served exclusively by public.get_public_case_study(),
-- so `anon` needs no table grants at all.
-- ============================================================================
create policy portfolios_select on public.portfolios
  for select to authenticated
  using (user_id = auth.uid() or is_public or public.is_staff());

create policy portfolios_write_self on public.portfolios
  for insert to authenticated
  with check (user_id = auth.uid());

create policy portfolios_update_self on public.portfolios
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy portfolios_delete_self on public.portfolios
  for delete to authenticated
  using (user_id = auth.uid());

-- `view_count` and `share_token` are maintained server-side.
revoke update on public.portfolios from authenticated;
grant update (slug, title, headline, bio, accent, is_public, watermark, published_at)
  on public.portfolios to authenticated;

create policy portfolio_items_select on public.portfolio_items
  for select to authenticated
  using (
    exists (
      select 1 from public.portfolios p
      where p.id = portfolio_items.portfolio_id
        and (p.user_id = auth.uid() or p.is_public or public.is_staff())
    )
  );

-- A learner may only feature their OWN submissions in their OWN portfolio.
create policy portfolio_items_write_self on public.portfolio_items
  for insert to authenticated
  with check (
    exists (
      select 1 from public.portfolios p
      where p.id = portfolio_items.portfolio_id and p.user_id = auth.uid()
    )
    and exists (
      select 1 from public.submissions s
      where s.id = portfolio_items.submission_id and s.user_id = auth.uid()
    )
  );

create policy portfolio_items_update_self on public.portfolio_items
  for update to authenticated
  using (
    exists (
      select 1 from public.portfolios p
      where p.id = portfolio_items.portfolio_id and p.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.portfolios p
      where p.id = portfolio_items.portfolio_id and p.user_id = auth.uid()
    )
  );

create policy portfolio_items_delete_self on public.portfolio_items
  for delete to authenticated
  using (
    exists (
      select 1 from public.portfolios p
      where p.id = portfolio_items.portfolio_id and p.user_id = auth.uid()
    )
  );

-- ============================================================================
-- SYNC TELEMETRY — append-only from the device
-- ============================================================================
create policy sync_events_select_self on public.sync_events
  for select to authenticated
  using (user_id = auth.uid() or public.is_staff());

create policy sync_events_insert_self on public.sync_events
  for insert to authenticated
  with check (user_id = auth.uid());

revoke update, delete on public.sync_events from authenticated, anon;

-- ============================================================================
-- FUNCTION GRANTS — the sanctioned write surface
-- ============================================================================
grant execute on function public.is_day_unlocked(uuid, uuid) to authenticated;
grant execute on function public.upsert_submission(
  uuid, uuid, submission_state, text, jsonb, jsonb, jsonb, text, timestamptz, text
) to authenticated;
grant execute on function public.complete_day_one(uuid, uuid, jsonb, int) to authenticated;
grant execute on function public.reveal_hint(uuid, boolean) to authenticated;
grant execute on function public.unlock_challenge(uuid) to authenticated;
grant execute on function public.get_task_hint(uuid) to authenticated;

-- Deliberately NOT granted to any client role: `settle_purchase` and
-- `grant_due_credits` are the two functions that create credits out of nothing,
-- and they are reachable only by the service role — from the verified gateway
-- callback and from the scheduler respectively.

-- Public case study: anonymous visitors get exactly these two entry points.
grant execute on function public.get_public_case_study(citext) to anon, authenticated;
grant execute on function public.bump_portfolio_views(citext) to anon, authenticated;

-- ============================================================================
-- STORAGE
--   submissions       (private) — learner work, path: {user_id}/{task_id}/{file}
--   portfolio-covers  (public)  — case-study imagery, path: {user_id}/{file}
--   hints             (private) — tool tutorials, served via signed URL once the
--                                 owning challenge has been bought
--   avatars           (public)  — profile pictures, path: {user_id}/{file}
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('submissions', 'submissions', false, 52428800,
   array['image/png','image/jpeg','image/webp','image/gif','image/svg+xml',
         'application/pdf','video/mp4','application/zip']),
  ('portfolio-covers', 'portfolio-covers', true, 10485760,
   array['image/png','image/jpeg','image/webp','image/avif']),
  ('hints', 'hints', false, 104857600,
   array['video/mp4','image/gif','image/webp','text/vtt']),
  -- Small on purpose: an avatar is a 96-pixel square, and a 2 MB ceiling is
  -- already generous for one.
  ('avatars', 'avatars', true, 2097152,
   array['image/png','image/jpeg','image/webp'])
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Learners read/write only inside their own {user_id}/… prefix.
create policy submissions_storage_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'submissions'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.directs_learner(nullif((storage.foldername(name))[1], '')::uuid)
    )
  );

create policy submissions_storage_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'submissions'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy submissions_storage_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'submissions'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy submissions_storage_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'submissions'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Covers are world-readable (that is the point of a public case study).
create policy covers_storage_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'portfolio-covers');

create policy covers_storage_write on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'portfolio-covers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy covers_storage_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'portfolio-covers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy covers_storage_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'portfolio-covers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Hint media: readable only for tasks the learner has paid to unlock. The
-- object path must be `hints/{tool_slug}/…` and the learner must have revealed
-- the tutorial for some task using that tool.
create policy hints_storage_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'hints'
    and exists (
      select 1
      from public.hint_reveals hr
      join public.tasks t on t.id = hr.task_id
      where hr.user_id = auth.uid()
        and t.tool_slug = (storage.foldername(name))[1]
    )
  );

-- ----------------------------------------------------------------------------
-- Avatars — public to read, owner-scoped to write
--
-- Public because the image is embedded in the public case study, and a signed
-- URL there would expire in the middle of somebody reading it. The path prefix
-- is the user id, so nobody can overwrite somebody else's face.
-- ----------------------------------------------------------------------------
create policy avatars_storage_read on storage.objects
  for select to authenticated, anon
  using (bucket_id = 'avatars');

create policy avatars_storage_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy avatars_storage_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy avatars_storage_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

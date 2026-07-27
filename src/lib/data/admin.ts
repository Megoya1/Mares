'use client';

import { getSupabaseBrowser } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/env';
import { getSubmissions, notifyChange } from '@/lib/data/repo';
import {
  ART_DIRECTOR,
  DAYS,
  TASKS,
  TRACKS,
  TRACK_ORDER,
  type TrackSlug,
} from '@/lib/data/curriculum';
import type { SubmissionState } from '@/types/database';

/**
 * Admin data layer — the art director's view.
 *
 * Mirrors the learner repository's contract: reads resolve locally so the screen
 * always renders, and a configured Supabase project replaces the local set. The
 * demo cohort below is deterministic (seeded PRNG) so the roster, the queue and
 * the funnel stay stable between reloads — an admin surface that reshuffles on
 * every render is impossible to evaluate.
 */

export const DIRECTOR = ART_DIRECTOR;

/* -------------------------------------------------------------------------- */
/* Deterministic demo cohort                                                  */
/* -------------------------------------------------------------------------- */

/** xorshift32 — small, stable, no dependency. */
function rng(seed: number) {
  let x = seed || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return ((x >>> 0) % 10000) / 10000;
  };
}

const LEARNER_NAMES = [
  'سارة العبدالله',
  'عبدالرحمن الزهراني',
  'ليان الحربي',
  'فهد العتيبي',
  'نورة القحطاني',
  'مريم بن سالم',
  'خالد الدوسري',
  'هند المطيري',
  'يوسف الشمري',
  'رهف العنزي',
  'بدر الغامدي',
  'جواهر السبيعي',
];

export interface AdminLearner {
  id: string;
  name: string;
  initial: string;
  track: TrackSlug;
  currentDay: number;
  delivered: number;
  total: number;
  approved: number;
  awaitingReview: number;
  streak: number;
  credits: number;
  lastActiveDaysAgo: number;
  avgScore: number | null;
  /** Derived: no delivery in 3+ days while the track is still open. */
  atRisk: boolean;
}

function buildDemoCohort(): AdminLearner[] {
  const random = rng(20260727);

  return LEARNER_NAMES.map((name, index) => {
    const track = TRACK_ORDER[index % 3] as TrackSlug;
    const total = 14;
    const currentDay = 1 + Math.floor(random() * 13);
    const delivered = Math.max(0, currentDay - Math.floor(random() * 3));
    const approved = Math.floor(delivered * (0.4 + random() * 0.5));
    const awaitingReview = Math.max(0, Math.min(delivered - approved, 1 + Math.floor(random() * 2)));
    const lastActiveDaysAgo = Math.floor(random() * 6);
    const scored = approved > 0;

    return {
      id: `demo-${index + 1}`,
      name,
      initial: name.charAt(0),
      track,
      currentDay,
      delivered,
      total,
      approved,
      awaitingReview,
      streak: lastActiveDaysAgo === 0 ? 1 + Math.floor(random() * 6) : 0,
      credits: 100 + delivered * (60 + Math.floor(random() * 60)),
      lastActiveDaysAgo,
      avgScore: scored ? 62 + Math.floor(random() * 33) : null,
      atRisk: lastActiveDaysAgo >= 3 && delivered < total,
    } satisfies AdminLearner;
  });
}

const DEMO_COHORT = buildDemoCohort();

/* -------------------------------------------------------------------------- */
/* Overview                                                                   */
/* -------------------------------------------------------------------------- */

export interface CohortOverview {
  learners: number;
  active7d: number;
  atRisk: number;
  awaitingReview: number;
  deliveredTotal: number;
  approvedTotal: number;
  avgScore: number | null;
  /** Completion per day 1..14, aggregated across tracks — the drop-off curve. */
  funnel: { day: number; delivered: number }[];
  byTrack: { track: TrackSlug; title: string; learners: number; delivered: number; total: number }[];
  isDemo: boolean;
}

export async function getCohortOverview(): Promise<CohortOverview> {
  const learners = await getLearners();

  const funnel = Array.from({ length: 14 }, (_, i) => ({
    day: i + 1,
    delivered: learners.filter((l) => l.delivered >= i + 1).length,
  }));

  const scored = learners.filter((l) => l.avgScore != null);

  return {
    learners: learners.length,
    active7d: learners.filter((l) => l.lastActiveDaysAgo <= 7).length,
    atRisk: learners.filter((l) => l.atRisk).length,
    awaitingReview: learners.reduce((sum, l) => sum + l.awaitingReview, 0),
    deliveredTotal: learners.reduce((sum, l) => sum + l.delivered, 0),
    approvedTotal: learners.reduce((sum, l) => sum + l.approved, 0),
    avgScore:
      scored.length > 0
        ? Math.round(scored.reduce((sum, l) => sum + (l.avgScore ?? 0), 0) / scored.length)
        : null,
    funnel,
    byTrack: TRACK_ORDER.map((slug) => {
      const inTrack = learners.filter((l) => l.track === slug);
      return {
        track: slug,
        title: TRACKS[slug].title,
        learners: inTrack.length,
        delivered: inTrack.reduce((sum, l) => sum + l.delivered, 0),
        total: inTrack.length * 14,
      };
    }),
    isDemo: !isSupabaseConfigured,
  };
}

/* -------------------------------------------------------------------------- */
/* Roster                                                                     */
/* -------------------------------------------------------------------------- */

export async function getLearners(): Promise<AdminLearner[]> {
  const supabase = getSupabaseBrowser();

  if (!supabase || !isSupabaseConfigured) return DEMO_COHORT;

  /*
   * Real cohort. RLS restricts this to learners in a cohort the caller directs,
   * so an art director sees their own roster and nothing else.
   */
  const [{ data: profiles }, { data: enrollments }, { data: submissions }, { data: credits }] =
    await Promise.all([
      supabase.from('profiles').select('id, full_name, role').eq('role', 'apprentice'),
      supabase.from('enrollments').select('user_id, sprint_id, current_day, streak_count, last_active_on'),
      supabase.from('submissions').select('user_id, task_id, status, score'),
      supabase.from('user_credits').select('user_id, balance'),
    ]);

  if (!profiles || profiles.length === 0) return DEMO_COHORT;

  const trackBySprint = new Map(TRACK_ORDER.map((slug) => [TRACKS[slug].id, slug]));

  return profiles.map((profile) => {
    const enrollment = enrollments?.find((e) => e.user_id === profile.id);
    const mine = submissions?.filter((s) => s.user_id === profile.id) ?? [];
    const delivered = mine.filter((s) =>
      (['submitted', 'in_review', 'approved'] as SubmissionState[]).includes(s.status),
    );
    const approved = mine.filter((s) => s.status === 'approved');
    const scores = approved.map((s) => s.score).filter((n): n is number => n != null);
    const lastActive = enrollment?.last_active_on
      ? Math.floor((Date.now() - new Date(enrollment.last_active_on).getTime()) / 86_400_000)
      : 99;
    const name = profile.full_name ?? 'متدرب';

    return {
      id: profile.id,
      name,
      initial: name.charAt(0),
      track: trackBySprint.get(enrollment?.sprint_id ?? '') ?? 'foundations',
      currentDay: enrollment?.current_day ?? 1,
      delivered: delivered.length,
      total: 14,
      approved: approved.length,
      awaitingReview: mine.filter((s) => s.status === 'submitted' || s.status === 'in_review').length,
      streak: enrollment?.streak_count ?? 0,
      credits: credits?.find((c) => c.user_id === profile.id)?.balance ?? 0,
      lastActiveDaysAgo: lastActive,
      avgScore:
        scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
      atRisk: lastActive >= 3 && delivered.length < 14,
    } satisfies AdminLearner;
  });
}

/* -------------------------------------------------------------------------- */
/* Review queue                                                               */
/* -------------------------------------------------------------------------- */

export interface ReviewItem {
  submissionId: string;
  learnerId: string;
  learnerName: string;
  learnerInitial: string;
  track: TrackSlug;
  trackTitle: string;
  dayNumber: number;
  taskId: string;
  taskTitle: string;
  objective: string;
  deliverable: string;
  variantLabel: string | null;
  notes: string | null;
  fileCount: number;
  auditScore: number | null;
  auditVerdict: string | null;
  submittedAt: string | null;
  waitingDays: number;
  status: SubmissionState;
  isDemo: boolean;
}

function dayNumberFor(taskId: string): number {
  const task = TASKS.find((t) => t.id === taskId);
  const day = DAYS.find((d) => d.id === task?.sprint_day_id);
  return day?.day_number ?? 1;
}

function trackFor(taskId: string): TrackSlug {
  const task = TASKS.find((t) => t.id === taskId);
  const day = DAYS.find((d) => d.id === task?.sprint_day_id);
  const slug = TRACK_ORDER.find((s) => TRACKS[s].id === day?.sprint_id);
  return slug ?? 'foundations';
}

/**
 * The queue the art director actually works from.
 *
 * In demo mode it is built from the learner's *own* submissions plus the demo
 * cohort's pending counts, so the screen shows a realistic mixed queue without
 * inventing submission content that does not exist.
 */
export async function getReviewQueue(): Promise<ReviewItem[]> {
  const supabase = getSupabaseBrowser();

  if (supabase && isSupabaseConfigured) {
    const { data } = await supabase
      .from('submissions')
      .select('id, user_id, task_id, status, notes, files, score, audit, submitted_at, variant_choice')
      .in('status', ['submitted', 'in_review'])
      .order('submitted_at', { ascending: true })
      .limit(100);

    if (data && data.length > 0) {
      const learners = await getLearners();
      return data.map((row) => {
        const task = TASKS.find((t) => t.id === row.task_id);
        const learner = learners.find((l) => l.id === row.user_id);
        const track = trackFor(row.task_id);
        const variant = task?.variants.find((v) => v.id === row.variant_choice);
        return {
          submissionId: row.id,
          learnerId: row.user_id,
          learnerName: learner?.name ?? 'متدرب',
          learnerInitial: (learner?.name ?? 'م').charAt(0),
          track,
          trackTitle: TRACKS[track].title,
          dayNumber: dayNumberFor(row.task_id),
          taskId: row.task_id,
          taskTitle: task?.assignment ?? 'مهمة',
          objective: task?.skill_objective ?? '',
          deliverable: task?.deliverable ?? '',
          variantLabel: variant?.label ?? null,
          notes: row.notes,
          fileCount: Array.isArray(row.files) ? row.files.length : 0,
          auditScore: row.audit?.score ?? null,
          auditVerdict: row.audit?.verdict ?? null,
          submittedAt: row.submitted_at,
          waitingDays: row.submitted_at
            ? Math.floor((Date.now() - new Date(row.submitted_at).getTime()) / 86_400_000)
            : 0,
          status: row.status,
          isDemo: false,
        } satisfies ReviewItem;
      });
    }
  }

  /* Local queue: the learner's own delivered work, awaiting the director. */
  const mine = await getSubmissions();
  const pending = mine.filter((s) => s.status === 'submitted' || s.status === 'in_review');

  return pending.map((submission) => {
    const task = TASKS.find((t) => t.id === submission.task_id);
    const track = trackFor(submission.task_id);
    const variant = task?.variants.find((v) => v.id === submission.variant_choice);

    return {
      submissionId: submission.id,
      learnerId: 'local',
      learnerName: 'تسليمك',
      learnerInitial: 'أ',
      track,
      trackTitle: TRACKS[track].title,
      dayNumber: dayNumberFor(submission.task_id),
      taskId: submission.task_id,
      taskTitle: task?.assignment ?? 'مهمة',
      objective: task?.skill_objective ?? '',
      deliverable: task?.deliverable ?? '',
      variantLabel: variant?.label ?? null,
      notes: submission.notes,
      fileCount: submission.files.length,
      auditScore: submission.audit?.score ?? null,
      auditVerdict: submission.audit?.verdict ?? null,
      submittedAt: submission.submitted_at,
      waitingDays: submission.submitted_at
        ? Math.floor((Date.now() - new Date(submission.submitted_at).getTime()) / 86_400_000)
        : 0,
      status: submission.status,
      isDemo: true,
    } satisfies ReviewItem;
  });
}

/* -------------------------------------------------------------------------- */
/* Grading                                                                    */
/* -------------------------------------------------------------------------- */

export interface GradeInput {
  submissionId: string;
  score: number;
  notes: string;
  decision: 'approved' | 'revise';
}

/**
 * Records a review decision.
 *
 * The reviewer columns are writable only by the cohort's art director — see the
 * `submissions_update_reviewer` policy — so this is one of the few paths that
 * writes straight to Supabase rather than through the learner outbox.
 */
export async function gradeSubmission(input: GradeInput): Promise<{ ok: boolean; error?: string }> {
  const supabase = getSupabaseBrowser();

  if (!supabase || !isSupabaseConfigured) {
    // Demo mode: apply to the local copy so the queue visibly clears.
    const { getDb } = await import('@/lib/offline/db');
    const db = await getDb();
    if (db) {
      const all = await db.getAll('submissions');
      const row = all.find((s) => s.id === input.submissionId);
      if (row) {
        await db.put('submissions', {
          ...row,
          status: input.decision,
          score: input.score,
          reviewer_notes: input.notes,
          reviewed_at: new Date().toISOString(),
        });
      }
    }
    notifyChange();
    return { ok: true };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { error } = await supabase
    .from('submissions')
    .update({
      status: input.decision,
      score: input.score,
      reviewer_notes: input.notes,
      reviewer_id: user?.id ?? null,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', input.submissionId);

  if (error) return { ok: false, error: error.message };
  notifyChange();
  return { ok: true };
}

/* -------------------------------------------------------------------------- */
/* Curriculum browser                                                         */
/* -------------------------------------------------------------------------- */

export interface CurriculumRow {
  track: TrackSlug;
  trackTitle: string;
  dayNumber: number;
  dayTitle: string;
  objective: string;
  assignment: string;
  variants: string[];
  deliverable: string;
  /** What the learner pays to open this day. */
  cost: number;
  minutes: number;
  tool: string;
  milestone: boolean;
  hasHintMedia: boolean;
}

export function getCurriculumRows(): CurriculumRow[] {
  return TASKS.map((task) => {
    const day = DAYS.find((d) => d.id === task.sprint_day_id);
    const slug = TRACK_ORDER.find((s) => TRACKS[s].id === day?.sprint_id) ?? 'foundations';
    return {
      track: slug,
      trackTitle: TRACKS[slug].title,
      dayNumber: day?.day_number ?? 0,
      dayTitle: day?.title ?? '',
      objective: task.skill_objective,
      assignment: task.assignment,
      variants: task.variants.map((v) => v.label),
      deliverable: task.deliverable,
      cost: task.credit_cost,
      minutes: task.estimated_minutes,
      tool: task.tool_slug ?? '—',
      milestone: day?.is_milestone ?? false,
      // No media is uploaded yet — the admin needs to see that gap plainly.
      hasHintMedia: false,
    } satisfies CurriculumRow;
  }).sort((a, b) =>
    a.track === b.track
      ? a.dayNumber - b.dayNumber
      : TRACK_ORDER.indexOf(a.track) - TRACK_ORDER.indexOf(b.track),
  );
}

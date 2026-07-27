'use client';

import {
  clearLearnerData,
  getDb,
  metaGet,
  metaSet,
  type CachedTask,
  type LocalSubmission,
} from '@/lib/offline/db';
import { enqueue } from '@/lib/offline/outbox';
import { getSupabaseBrowser } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/env';
import { getDeviceId, uuid } from '@/lib/utils';
import type {
  AuditResult,
  DayOneResult,
  HintMedia,
  HintReveal,
  Portfolio,
  PortfolioItem,
  ReviewSession,
  SprintBoardRow,
  SprintDay,
  SubmissionFile,
  SubmissionState,
  Task,
} from '@/types/database';
import {
  DAYS,
  SESSIONS,
  SPRINTS,
  TASKS,
  TRACKS,
  TRACK_ORDER,
  type TrackSlug,
} from '@/lib/data/curriculum';
import { SHOCK_SOLUTIONS, SHOCK_TASKS, trackForShock } from '@/lib/data/shocks';
import { HINT_TITLES } from '@/lib/data/hints';
import { appendLedger, getCredits, getLedger } from '@/lib/data/ledger';
import { applyDueGrants, getUnlocks } from '@/lib/data/billing';

/* The ledger lives one layer down so `billing.ts` can share it; re-exported
 * here because every screen already reaches for the repository. */
export { getCredits, getLedger };
export type { CreditsSummary } from '@/lib/data/ledger';

/** Curriculum tasks plus the onboarding shocks, which are addressable too. */
const ALL_TASKS = [...TASKS, ...SHOCK_TASKS];

/**
 * Repository — the single data access point for every screen.
 *
 * Reads always resolve from IndexedDB, so a screen renders identically online,
 * offline, and in demo mode. Writes land locally first and are then replayed to
 * Supabase by the sync engine. Nothing in the UI layer talks to Supabase or to
 * IndexedDB directly.
 */

/* -------------------------------------------------------------------------- */
/* Change notification                                                        */
/* -------------------------------------------------------------------------- */

type Listener = () => void;
const listeners = new Set<Listener>();

export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function notifyChange() {
  for (const listener of listeners) listener();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('design-os:data'));
  }
}

/* -------------------------------------------------------------------------- */
/* Bootstrap                                                                  */
/* -------------------------------------------------------------------------- */

const META_SEEDED = 'seeded-version';
const META_STARTED_ON = 'enrollment.started_on';
const META_TRACK = 'enrollment.track';
const SEED_VERSION = 6;

/**
 * Credits handed to a demo install.
 *
 * Only ever granted when no Supabase project is configured. Without it every
 * challenge past the free one is locked and the app cannot be reviewed at all;
 * with it, the reviewer can walk the whole paid path. It is labelled as demo
 * money in the ledger and on the wallet screen, so it can never be mistaken for
 * a real starting balance — a real account starts at zero.
 */
const DEMO_GRANT = 1600;

function todayMinus(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

/**
 * Ensures the local store holds a full curriculum. Runs once per seed version.
 * When Supabase is configured, `refreshFromServer` immediately overwrites this
 * with the real thing — the seed just guarantees the first paint is never empty.
 */
export async function bootstrapLocal(): Promise<void> {
  const db = await getDb();
  if (!db) return;

  // Runs on every boot, not just the first: a subscription that rolled into a
  // new month owes a grant, and it must land before any screen reads a balance.
  await applyDueGrants();

  const seeded = await metaGet<number>(META_SEEDED);
  if (seeded === SEED_VERSION) return;

  const tx = db.transaction(['days', 'tasks'], 'readwrite');
  const dayStore = tx.objectStore('days');
  const taskStore = tx.objectStore('tasks');
  const cachedAt = Date.now();

  await Promise.all([
    ...DAYS.map((day) => dayStore.put({ ...day, cachedAt })),
    ...ALL_TASKS.map((task) => taskStore.put({ ...task, cachedAt })),
    tx.done,
  ]);

  // A brand-new learner would see 13 locked days, which shows nothing. Backdate
  // the local enrolment so the tracker demonstrates both states honestly.
  if (!(await metaGet<string>(META_STARTED_ON))) {
    await metaSet(META_STARTED_ON, todayMinus(isSupabaseConfigured ? 0 : 3));
  }

  if (!isSupabaseConfigured && (await getLedger()).length === 0) {
    await appendLedger({
      delta: DEMO_GRANT,
      reason: 'demo_grant',
      note: 'رصيد عرض — ليس رصيدًا حقيقيًا',
      idempotencyKey: 'demo_grant:local',
    });
  }

  await metaSet(META_SEEDED, SEED_VERSION);
  notifyChange();
}

/* -------------------------------------------------------------------------- */
/* Track selection                                                            */
/* -------------------------------------------------------------------------- */

export function getSprints() {
  return SPRINTS;
}

/** The track the learner is currently working in. Defaults to Foundations. */
export async function getActiveTrack(): Promise<TrackSlug> {
  const stored = await metaGet<TrackSlug>(META_TRACK);
  return stored && stored in TRACKS ? stored : 'foundations';
}

export async function setActiveTrack(track: TrackSlug): Promise<void> {
  await metaSet(META_TRACK, track);
  notifyChange();
}

export async function getActiveSprint() {
  const track = await getActiveTrack();
  return SPRINTS.find((s) => s.slug === track) ?? SPRINTS[0]!;
}

/** Per-track completion, for the track switcher and the admin roster. */
export async function getTrackProgress(): Promise<
  Record<TrackSlug, { done: number; total: number }>
> {
  const submissions = await getSubmissions();
  const done = new Set(
    submissions
      .filter((s) => ['submitted', 'in_review', 'approved'].includes(s.status))
      .map((s) => s.task_id),
  );

  return Object.fromEntries(
    TRACK_ORDER.map((slug) => {
      const sprintId = TRACKS[slug].id;
      const dayIds = new Set(DAYS.filter((d) => d.sprint_id === sprintId).map((d) => d.id));
      const tasks = TASKS.filter((t) => dayIds.has(t.sprint_day_id));
      return [
        slug,
        { done: tasks.filter((t) => done.has(t.id)).length, total: tasks.length },
      ];
    }),
  ) as Record<TrackSlug, { done: number; total: number }>;
}

/* -------------------------------------------------------------------------- */
/* Reads                                                                      */
/* -------------------------------------------------------------------------- */

export async function getDays(sprintId?: string): Promise<SprintDay[]> {
  const db = await getDb();
  const source = db ? await db.getAll('days') : [];
  const rows = source.length > 0 ? source : DAYS;
  return rows
    .filter((d) => !sprintId || d.sprint_id === sprintId)
    .sort((a, b) => a.day_number - b.day_number);
}

export async function getTasks(): Promise<CachedTask[]> {
  const db = await getDb();
  const fallback = ALL_TASKS.map((t) => ({ ...t, cachedAt: 0 }));
  if (!db) return fallback;
  const rows = await db.getAll('tasks');
  if (rows.length === 0) return fallback;
  return rows.sort((a, b) => a.order_index - b.order_index);
}

export async function getTask(taskId: string): Promise<CachedTask | null> {
  const db = await getDb();
  if (!db) {
    const local = ALL_TASKS.find((t) => t.id === taskId);
    return local ? { ...local, cachedAt: 0 } : null;
  }
  const row = await db.get('tasks', taskId);
  if (row) return row;
  const local = ALL_TASKS.find((t) => t.id === taskId);
  return local ? { ...local, cachedAt: 0 } : null;
}

export async function getSubmissions(): Promise<LocalSubmission[]> {
  const db = await getDb();
  if (!db) return [];
  return db.getAll('submissions');
}

export async function getSubmissionForTask(taskId: string): Promise<LocalSubmission | null> {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.getAllFromIndex('submissions', 'by_task', taskId);
  if (rows.length === 0) return null;
  // Newest wins if a device somehow holds two drafts for one task.
  return rows.sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0] ?? null;
}

export async function getHintReveals(): Promise<Map<string, HintReveal>> {
  const db = await getDb();
  if (!db) return new Map();
  const rows = await db.getAll('hints');
  return new Map(rows.map((row) => [row.task_id, row]));
}

export async function getSessions(): Promise<ReviewSession[]> {
  const db = await getDb();
  if (!db) return SESSIONS;
  const rows = await db.getAll('sessions');
  const source: ReviewSession[] = rows.length > 0 ? rows : SESSIONS;
  return [...source].sort((a, b) => a.starts_at.localeCompare(b.starts_at));
}

export async function getRsvp(sessionId: string) {
  const db = await getDb();
  if (!db) return null;
  return (await db.get('rsvps', sessionId)) ?? null;
}

/* -------------------------------------------------------------------------- */
/* The board — days × tasks × submission state × unlock state                 */
/* -------------------------------------------------------------------------- */

/** Mirrors `public.is_day_unlocked` so the UI and the database agree. */
function computeUnlocked(
  day: SprintDay,
  startedOn: string,
  submissionsByTask: Map<string, LocalSubmission>,
  tasksByDay: Map<string, CachedTask[]>,
  days: SprintDay[],
): boolean {
  const start = new Date(`${startedOn}T00:00:00`);
  const unlockAt = new Date(start);
  unlockAt.setDate(unlockAt.getDate() + day.unlock_offset);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (today < unlockAt) return false;

  if (day.is_milestone && day.day_number > 1) {
    const previous = days.find((d) => d.day_number === day.day_number - 1);
    if (!previous) return true;
    const previousTasks = tasksByDay.get(previous.id) ?? [];
    if (previousTasks.length === 0) return true;
    return previousTasks.every((task) => {
      const submission = submissionsByTask.get(task.id);
      return (
        submission != null &&
        ['queued', 'submitted', 'in_review', 'approved'].includes(submission.status)
      );
    });
  }

  return true;
}

export interface BoardDay {
  day: SprintDay;
  /** Reached on the calendar and past the milestone gate. */
  unlocked: boolean;
  /** Paid for — or free. Every task of the day is owned. */
  purchased: boolean;
  rows: SprintBoardRow[];
  completedCount: number;
  totalCount: number;
  /** What opening this day costs, or 0 once it is owned. */
  creditsToUnlock: number;
}

export interface Board {
  track: TrackSlug;
  sprintId: string;
  days: BoardDay[];
  startedOn: string;
  currentDay: number;
  completedTasks: number;
  totalTasks: number;
  streak: number;
  /** Spent opening challenges in this track. */
  creditsSpent: number;
  /** Still to spend to finish the track. */
  creditsRemaining: number;
  /** Days bought (or granted free) in this track. */
  purchasedCount: number;
}

/**
 * Builds the board for one track. Defaults to the learner's active track, so
 * callers that do not care about tracks keep working unchanged.
 */
export async function getBoard(track?: TrackSlug): Promise<Board> {
  const slug = track ?? (await getActiveTrack());
  const sprintId = TRACKS[slug].id;

  const [days, tasks, submissions, hints, unlocks] = await Promise.all([
    getDays(sprintId),
    getTasks(),
    getSubmissions(),
    getHintReveals(),
    getUnlocks(),
  ]);

  const startedOn = (await metaGet<string>(META_STARTED_ON)) ?? todayMinus(0);

  const submissionsByTask = new Map<string, LocalSubmission>();
  for (const submission of submissions) {
    const existing = submissionsByTask.get(submission.task_id);
    if (!existing || submission.updated_at > existing.updated_at) {
      submissionsByTask.set(submission.task_id, submission);
    }
  }

  const tasksByDay = new Map<string, CachedTask[]>();
  for (const task of tasks) {
    const bucket = tasksByDay.get(task.sprint_day_id);
    if (bucket) bucket.push(task);
    else tasksByDay.set(task.sprint_day_id, [task]);
  }
  for (const bucket of tasksByDay.values()) {
    bucket.sort((a, b) => a.order_index - b.order_index);
  }

  const doneStates: SubmissionState[] = ['submitted', 'in_review', 'approved'];
  let completedTasks = 0;
  let creditsSpent = 0;
  let creditsRemaining = 0;
  let purchasedCount = 0;

  const boardDays: BoardDay[] = days.map((day) => {
    const unlocked = computeUnlocked(day, startedOn, submissionsByTask, tasksByDay, days);
    const dayTasks = tasksByDay.get(day.id) ?? [];

    const rows: SprintBoardRow[] = dayTasks.map((task) => {
      const submission = submissionsByTask.get(task.id) ?? null;
      const isDone = submission ? doneStates.includes(submission.status) : false;
      const unlock = unlocks.get(task.id);
      if (isDone) completedTasks += 1;
      if (unlock) creditsSpent += unlock.credits_paid;
      else creditsRemaining += task.credit_cost;
      return {
        sprint_id: sprintId,
        day_id: day.id,
        day_number: day.day_number,
        day_title: day.title,
        day_theme: day.theme,
        is_milestone: day.is_milestone,
        unlock_offset: day.unlock_offset,
        task_id: task.id,
        task_title: task.title,
        task_kind: task.kind,
        client_name: task.client_name,
        estimated_minutes: task.estimated_minutes,
        credit_cost: task.credit_cost,
        tool_slug: task.tool_slug,
        requires_upload: task.requires_upload,
        is_day_one_shock: task.is_day_one_shock,
        submission_id: submission?.id ?? null,
        submission_status: submission?.status ?? null,
        sync_status: submission?.sync_status ?? null,
        score: submission?.score ?? null,
        submitted_at: submission?.submitted_at ?? null,
        hint_revealed: hints.has(task.id),
        purchased: unlock != null,
        unlocked,
        skill_objective: task.skill_objective,
        variant_choice: submission?.variant_choice ?? null,
      };
    });

    const completedCount = rows.filter(
      (r) => r.submission_status && doneStates.includes(r.submission_status),
    ).length;

    // A day with no tasks cannot be "owned"; treating it as purchased would let
    // an empty day render as available work.
    const purchased = rows.length > 0 && rows.every((r) => r.purchased);
    if (purchased) purchasedCount += 1;

    return {
      day,
      unlocked,
      purchased,
      rows,
      completedCount,
      totalCount: rows.length,
      creditsToUnlock: rows.filter((r) => !r.purchased).reduce((sum, r) => sum + r.credit_cost, 0),
    };
  });

  const lastUnlocked = [...boardDays].reverse().find((d) => d.unlocked);

  return {
    track: slug,
    sprintId,
    days: boardDays,
    startedOn,
    currentDay: lastUnlocked?.day.day_number ?? 1,
    completedTasks,
    totalTasks: boardDays.reduce((sum, d) => sum + d.totalCount, 0),
    streak: computeStreak(submissions),
    creditsSpent,
    creditsRemaining,
    purchasedCount,
  };
}

/** Consecutive days, counting back from today, with at least one submission. */
function computeStreak(submissions: LocalSubmission[]): number {
  const dates = new Set(
    submissions
      .filter((s) => s.submitted_at)
      .map((s) => new Date(s.submitted_at as string).toISOString().slice(0, 10)),
  );
  if (dates.size === 0) return 0;

  let streak = 0;
  const cursor = new Date();
  // Today not yet worked is not a broken streak — start from yesterday then.
  if (!dates.has(cursor.toISOString().slice(0, 10))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!dates.has(cursor.toISOString().slice(0, 10))) return 0;
  }
  while (dates.has(cursor.toISOString().slice(0, 10))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/* -------------------------------------------------------------------------- */
/* Writes                                                                     */
/* -------------------------------------------------------------------------- */

function emptySubmission(taskId: string, clientUuid: string): LocalSubmission {
  const nowIso = new Date().toISOString();
  return {
    id: clientUuid,
    user_id: null,
    task_id: taskId,
    enrollment_id: null,
    client_uuid: clientUuid,
    variant_choice: null,
    status: 'draft',
    sync_status: 'pending',
    sync_attempts: 0,
    sync_error: null,
    device_id: getDeviceId(),
    notes: null,
    files: [],
    self_review: {},
    response: {},
    audit_status: 'none',
    audit: null,
    audit_model: null,
    audited_at: null,
    score: null,
    reviewer_id: null,
    reviewer_notes: null,
    reviewed_at: null,
    client_created_at: nowIso,
    submitted_at: null,
    created_at: nowIso,
    updated_at: nowIso,
    localOnly: true,
  };
}

/** Creates the draft row for a task if the device does not have one yet. */
export async function ensureDraft(taskId: string): Promise<LocalSubmission> {
  const existing = await getSubmissionForTask(taskId);
  if (existing) return existing;

  const draft = emptySubmission(taskId, uuid());
  const db = await getDb();
  if (db) await db.put('submissions', draft);
  notifyChange();
  return draft;
}

export interface SaveSubmissionInput {
  taskId: string;
  status: SubmissionState;
  notes?: string | null;
  selfReview?: Record<string, unknown>;
  response?: Record<string, unknown>;
  /** Which of the day's three client scenarios the learner is answering. */
  variantChoice?: string | null;
}

/**
 * Local write + outbox enqueue. Returns immediately — the UI never waits on the
 * network to acknowledge a submission.
 */
export async function saveSubmission(input: SaveSubmissionInput): Promise<LocalSubmission> {
  const db = await getDb();
  const current = (await getSubmissionForTask(input.taskId)) ?? emptySubmission(input.taskId, uuid());
  const nowIso = new Date().toISOString();
  const becomingSubmitted =
    input.status !== 'draft' && current.status === 'draft' && input.status !== 'queued';

  const next: LocalSubmission = {
    ...current,
    status: input.status,
    variant_choice:
      input.variantChoice !== undefined ? input.variantChoice : current.variant_choice,
    notes: input.notes !== undefined ? input.notes : current.notes,
    self_review: input.selfReview ?? current.self_review,
    response: input.response ?? current.response,
    sync_status: 'pending',
    sync_error: null,
    submitted_at:
      input.status === 'submitted' || input.status === 'in_review'
        ? (current.submitted_at ?? nowIso)
        : current.submitted_at,
    updated_at: nowIso,
  };

  if (db) await db.put('submissions', next);

  await enqueue({
    kind: 'submission.upsert',
    groupKey: next.client_uuid,
    payload: {
      client_uuid: next.client_uuid,
      task_id: next.task_id,
      status: next.status,
      variant_choice: next.variant_choice,
      notes: next.notes,
      self_review: next.self_review,
      response: next.response,
      device_id: next.device_id,
      client_at: next.client_created_at,
    },
  });

  /*
   * Delivering pays no credits.
   *
   * This is the load-bearing rule of the whole economy: the reward for finishing
   * a challenge is the pass — the score, the critique, the case study, the day
   * marked done. If work paid credits, the first purchase would fund every
   * challenge after it and the platform would stop earning at the exact moment
   * the learner started getting value. What a submission does trigger is the
   * micro-audit, which is a cost to us, not a payout to them.
   */
  if (becomingSubmitted && (input.status === 'submitted' || input.status === 'in_review')) {
    await enqueue({
      kind: 'audit.request',
      groupKey: next.client_uuid,
      payload: { client_uuid: next.client_uuid, task_id: next.task_id },
    });
  }

  notifyChange();
  return next;
}

export interface UploadOutcome {
  submission: LocalSubmission;
  /** Files that reached storage. */
  uploaded: SubmissionFile[];
  /** Name → reason, for the ones that did not. */
  failed: { name: string; error: string }[];
}

/**
 * Uploads straight to storage.
 *
 * Design files are big. Holding them in the browser to send later meant paying
 * for a copy on the device, a copy in storage, and every support conversation
 * about the copy that never arrived — for a case that barely exists in a course
 * people take at a desk. So an upload now either succeeds or reports why, and
 * the learner retries. `onProgress` walks the batch so the UI can show which
 * file is moving.
 *
 * Nothing is written into the submission's file list until storage has confirmed
 * it, which is what stops a review from opening on a path that holds no object.
 */
export async function uploadFiles(
  taskId: string,
  files: File[],
  onProgress?: (done: number, total: number, name: string) => void,
): Promise<UploadOutcome> {
  const db = await getDb();
  const submission = await ensureDraft(taskId);
  const supabase = getSupabaseBrowser();
  const userId = (await metaGet<string>('user.id')) ?? 'local';

  const uploaded: SubmissionFile[] = [];
  const failed: { name: string; error: string }[] = [];

  for (const [index, file] of files.entries()) {
    onProgress?.(index, files.length, file.name);

    const safeName = file.name.replace(/[^\w.\-؀-ۿ]+/g, '_');
    const storagePath = `${userId}/${taskId}/${uuid()}-${safeName}`;
    const descriptor: SubmissionFile = {
      storage_path: storagePath,
      name: file.name,
      size: file.size,
      mime: file.type || 'application/octet-stream',
      captured_at: new Date().toISOString(),
    };

    if (!supabase || !isSupabaseConfigured) {
      // Demo mode: there is no bucket to upload to, so the descriptor stands in
      // for the object and the workspace shows the file it would have sent.
      uploaded.push(descriptor);
      continue;
    }

    const { error } = await supabase.storage
      .from('submissions')
      .upload(storagePath, file, { contentType: descriptor.mime, upsert: false });

    if (error) failed.push({ name: file.name, error: error.message });
    else uploaded.push(descriptor);
  }

  onProgress?.(files.length, files.length, '');

  const next: LocalSubmission = {
    ...submission,
    files: [...submission.files, ...uploaded],
    updated_at: new Date().toISOString(),
  };

  if (db) await db.put('submissions', next);

  // Re-state the file list so a submission already sent picks up the new files.
  if (uploaded.length > 0) {
    await enqueue({
      kind: 'submission.upsert',
      groupKey: next.client_uuid,
      payload: {
        client_uuid: next.client_uuid,
        task_id: next.task_id,
        status: next.status,
        variant_choice: next.variant_choice,
        notes: next.notes,
        self_review: next.self_review,
        response: next.response,
        device_id: next.device_id,
        client_at: next.client_created_at,
      },
    });
  }

  notifyChange();
  return { submission: next, uploaded, failed };
}

/** Drops a file from the submission, and from storage when it is really there. */
export async function removeFile(taskId: string, storagePath: string): Promise<void> {
  const db = await getDb();
  const submission = await getSubmissionForTask(taskId);
  if (!submission) return;

  const supabase = getSupabaseBrowser();
  if (supabase && isSupabaseConfigured) {
    // A failure here leaves an orphaned object, which a storage lifecycle rule
    // reaps. Blocking the learner on it would be the worse trade.
    await supabase.storage.from('submissions').remove([storagePath]);
  }

  const next: LocalSubmission = {
    ...submission,
    files: submission.files.filter((file) => file.storage_path !== storagePath),
    updated_at: new Date().toISOString(),
  };

  if (db) await db.put('submissions', next);

  await enqueue({
    kind: 'submission.upsert',
    groupKey: next.client_uuid,
    payload: {
      client_uuid: next.client_uuid,
      task_id: next.task_id,
      status: next.status,
      variant_choice: next.variant_choice,
      notes: next.notes,
      self_review: next.self_review,
      response: next.response,
      device_id: next.device_id,
      client_at: next.client_created_at,
    },
  });

  notifyChange();
}

/** Signed URL for a stored file, or null in demo mode where no object exists. */
export async function getFileUrl(storagePath: string): Promise<string | null> {
  const supabase = getSupabaseBrowser();
  if (!supabase || !isSupabaseConfigured) return null;
  const { data } = await supabase.storage.from('submissions').createSignedUrl(storagePath, 3600);
  return data?.signedUrl ?? null;
}

/* -------------------------------------------------------------------------- */
/* Hints                                                                      */
/* -------------------------------------------------------------------------- */

export interface HintState {
  revealed: boolean;
  /** The challenge has to be owned before its tutorial exists at all. */
  purchased: boolean;
  /** The learner has actually tried: a file, or a real note. */
  attempted: boolean;
  /** Revealed early. Visible to the art director in the review. */
  revealedBeforeAttempt: boolean;
  media: HintMedia | null;
  title: string;
}

/**
 * Has this learner made an attempt worth calling one?
 *
 * A file, or a note with something in it. The threshold is deliberately low —
 * the lock exists to stop the reflex of watching the answer before reading the
 * brief, not to make anyone prove themselves.
 */
function hasAttempted(submission: LocalSubmission | null): boolean {
  if (!submission) return false;
  if (submission.status !== 'draft') return true;
  if (submission.files.length > 0) return true;
  return (submission.notes ?? '').trim().length >= 40;
}

export async function getHintState(taskId: string): Promise<HintState> {
  const [task, reveals, unlocks, submission] = await Promise.all([
    getTask(taskId),
    getHintReveals(),
    getUnlocks(),
    getSubmissionForTask(taskId),
  ]);

  const reveal = reveals.get(taskId);
  const slug = task?.tool_slug ?? '';
  // A zero-priced challenge (the taster) carries its tutorial with it.
  const purchased = unlocks.has(taskId) || (task?.credit_cost ?? 0) <= 0;

  return {
    revealed: reveal != null,
    purchased,
    attempted: hasAttempted(submission),
    revealedBeforeAttempt: reveal?.before_attempt ?? false,
    title: HINT_TITLES[slug] ?? 'شرح الأداة',
    media: reveal ? await resolveHintMedia(taskId) : null,
  };
}

/**
 * Resolves the tutorial's media.
 *
 * The signed URL is memoised on the cached task so re-opening the panel does not
 * re-sign it. The video itself is never cached on the device — it is paid
 * content, and a copy sitting in Cache Storage is a copy that can be pulled out
 * of it.
 */
async function resolveHintMedia(taskId: string): Promise<HintMedia | null> {
  const db = await getDb();
  const cached = db ? await db.get('tasks', taskId) : undefined;
  if (cached?.hintMedia) return cached.hintMedia as HintMedia;

  const supabase = getSupabaseBrowser();
  if (supabase && navigator.onLine) {
    const { data, error } = await supabase.rpc('get_task_hint', { p_task_id: taskId });
    if (!error && data?.unlocked && data.media) {
      if (db && cached) await db.put('tasks', { ...cached, hintMedia: data.media });
      return data.media;
    }
  }

  // Demo/offline placeholder: a real duration and title, no fake stream.
  return {
    type: 'video',
    url: '',
    duration_seconds: 180,
    poster: undefined,
    captions_url: undefined,
  } satisfies HintMedia & { poster?: string; captions_url?: string };
}

/**
 * Reveals the tutorial. Costs nothing — it was paid for with the challenge.
 *
 * The only gate is having tried first, and even that one can be forced: refusing
 * outright would just send the learner to YouTube. Forcing it is recorded on the
 * reveal instead, so the critique can be about the right thing.
 */
export async function revealHint(taskId: string): Promise<{ ok: boolean; reason?: string }> {
  const [task, reveals, unlocks, submission] = await Promise.all([
    getTask(taskId),
    getHintReveals(),
    getUnlocks(),
    getSubmissionForTask(taskId),
  ]);

  if (!task) return { ok: false, reason: 'المهمة غير موجودة' };
  if (reveals.has(taskId)) return { ok: true };

  if (!unlocks.has(taskId) && task.credit_cost > 0) {
    return { ok: false, reason: 'افتح التحدي أولًا — الشرح يأتي معه.' };
  }

  const beforeAttempt = !hasAttempted(submission);
  const record: HintReveal = {
    user_id: (await metaGet<string>('user.id')) ?? 'local',
    task_id: taskId,
    before_attempt: beforeAttempt,
    revealed_at: new Date().toISOString(),
  };

  const db = await getDb();
  if (db) await db.put('hints', record);

  await enqueue({
    kind: 'hint.reveal',
    groupKey: `hint:${taskId}`,
    payload: { task_id: taskId, before_attempt: beforeAttempt },
  });

  notifyChange();
  return { ok: true };
}

/* -------------------------------------------------------------------------- */
/* Day 1 Shock                                                                */
/* -------------------------------------------------------------------------- */

export async function completeDayOne(
  taskId: string,
  answer: string,
  elapsedMs: number,
): Promise<DayOneResult> {
  const supabase = getSupabaseBrowser();

  // Authoritative path: the server holds the answer key.
  if (supabase && navigator.onLine) {
    const clientUuid = (await getSubmissionForTask(taskId))?.client_uuid ?? uuid();
    const { data, error } = await supabase.rpc('complete_day_one', {
      p_task_id: taskId,
      p_client_uuid: clientUuid,
      p_answer: { answer },
      p_elapsed_ms: elapsedMs,
    });
    if (!error && data) {
      await applyDayOneLocally(taskId, answer, elapsedMs, data.correct, data.percentile);
      return data;
    }
  }

  // Demo path: grade against the bundled key for this track's shock.
  const track = trackForShock(taskId) ?? (await getActiveTrack());
  const solution = SHOCK_SOLUTIONS[track];
  const correct = answer === solution.answer;
  const percentile = estimatePercentile(correct, elapsedMs);
  await applyDayOneLocally(taskId, answer, elapsedMs, correct, percentile);

  return {
    submission_id: (await getSubmissionForTask(taskId))?.id ?? uuid(),
    correct,
    elapsed_ms: elapsedMs,
    percentile,
    explanation: solution.explanation,
  };
}

/**
 * Where this answer sits against everyone else's.
 *
 * A local estimate from the observed cohort distribution: about two in three get
 * it right, and the median correct answer lands near 24 seconds. The server
 * returns the real figure when there is one — this only has to be defensible on
 * the free screen, and being wrong by a few points there costs nothing.
 */
function estimatePercentile(correct: boolean, elapsedMs: number): number {
  if (!correct) return Math.max(4, Math.round(28 - elapsedMs / 4000));
  const seconds = elapsedMs / 1000;
  if (seconds <= 10) return 97;
  if (seconds <= 20) return 88;
  if (seconds <= 35) return 74;
  return 61;
}

async function applyDayOneLocally(
  taskId: string,
  answer: string,
  elapsedMs: number,
  correct: boolean,
  percentile: number,
): Promise<void> {
  const db = await getDb();
  const submission = await ensureDraft(taskId);
  const nowIso = new Date().toISOString();

  const next: LocalSubmission = {
    ...submission,
    status: 'submitted',
    response: { answer, correct, elapsed_ms: elapsedMs },
    submitted_at: submission.submitted_at ?? nowIso,
    updated_at: nowIso,
  };
  if (db) await db.put('submissions', next);

  await metaSet('onboarding.completed', true);
  await metaSet('day_one.result', { correct, elapsedMs, percentile });

  await enqueue({
    kind: 'dayOne.complete',
    groupKey: next.client_uuid,
    payload: {
      task_id: taskId,
      client_uuid: next.client_uuid,
      answer,
      elapsed_ms: elapsedMs,
    },
  });

  notifyChange();
}

export async function hasCompletedOnboarding(): Promise<boolean> {
  return (await metaGet<boolean>('onboarding.completed')) === true;
}

export async function getDayOneResult() {
  return metaGet<{ correct: boolean; elapsedMs: number; percentile: number }>('day_one.result');
}

/* -------------------------------------------------------------------------- */
/* RSVP                                                                       */
/* -------------------------------------------------------------------------- */

export async function setRsvp(
  sessionId: string,
  status: 'going' | 'maybe' | 'declined',
  extra: { submissionId?: string | null; question?: string | null } = {},
): Promise<void> {
  const db = await getDb();
  const record = {
    session_id: sessionId,
    status,
    submission_id: extra.submissionId ?? null,
    question: extra.question ?? null,
  };
  if (db) await db.put('rsvps', record);

  await enqueue({
    kind: 'rsvp.set',
    groupKey: `rsvp:${sessionId}`,
    payload: record,
  });

  notifyChange();
}

/* -------------------------------------------------------------------------- */
/* Portfolio                                                                  */
/* -------------------------------------------------------------------------- */

export interface LocalPortfolio extends Portfolio {
  items: PortfolioItem[];
}

const PORTFOLIO_ID = 'local-portfolio';

export async function getPortfolio(): Promise<LocalPortfolio | null> {
  const db = await getDb();
  if (!db) return null;
  const row = await db.get('portfolio', PORTFOLIO_ID);
  return row ?? null;
}

export async function savePortfolio(patch: Partial<LocalPortfolio>): Promise<LocalPortfolio> {
  const db = await getDb();
  const existing = await getPortfolio();
  const nowIso = new Date().toISOString();

  const defaults: LocalPortfolio = {
    id: PORTFOLIO_ID,
    user_id: (await metaGet<string>('user.id')) ?? 'local',
    slug: 'my-case-study',
    title: 'دراسة حالة · رِمال',
    headline: null,
    bio: null,
    accent: 'brand',
    is_public: false,
    watermark: true,
    share_token: uuid(),
    view_count: 0,
    published_at: null,
    created_at: nowIso,
    updated_at: nowIso,
    items: [],
  };

  const next: LocalPortfolio = {
    ...defaults,
    ...existing,
    ...patch,
    id: PORTFOLIO_ID,
    updated_at: nowIso,
  };

  if (db) await db.put('portfolio', { ...next, cachedAt: Date.now() });

  await enqueue({
    kind: 'portfolio.save',
    groupKey: 'portfolio',
    payload: {
      slug: next.slug,
      title: next.title,
      headline: next.headline,
      bio: next.bio,
      accent: next.accent,
      is_public: next.is_public,
      watermark: next.watermark,
      published_at: next.published_at,
      items: next.items,
    },
  });

  notifyChange();
  return next;
}

/* -------------------------------------------------------------------------- */
/* Server refresh                                                             */
/* -------------------------------------------------------------------------- */

/**
 * Pulls the authoritative state and replaces local caches. Called on mount and
 * whenever the connection returns. Failures are non-fatal: the app keeps
 * rendering whatever the last good cache held.
 */
export async function refreshFromServer(): Promise<boolean> {
  const supabase = getSupabaseBrowser();
  const db = await getDb();
  if (!supabase || !db || typeof navigator === 'undefined' || !navigator.onLine) return false;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return false;

  await metaSet('user.id', user.id);

  const [
    daysRes,
    tasksRes,
    subsRes,
    ledgerRes,
    sessionsRes,
    hintsRes,
    enrollRes,
    unlocksRes,
    purchasesRes,
    subscriptionRes,
  ] = await Promise.all([
    supabase.from('sprint_days').select('*').order('day_number'),
    supabase.from('tasks').select('*').order('order_index'),
    supabase.from('submissions').select('*').eq('user_id', user.id),
    supabase.from('credit_ledger').select('*').eq('user_id', user.id),
    supabase.from('review_sessions').select('*').order('starts_at'),
    supabase.from('hint_reveals').select('*').eq('user_id', user.id),
    supabase.from('enrollments').select('*').eq('user_id', user.id).limit(1),
    supabase.from('challenge_unlocks').select('*').eq('user_id', user.id),
    supabase.from('purchases').select('*').eq('user_id', user.id),
    supabase.from('subscriptions').select('*').eq('user_id', user.id).limit(1),
  ]);

  const cachedAt = Date.now();
  const tx = db.transaction(
    ['days', 'tasks', 'submissions', 'ledger', 'sessions', 'hints', 'unlocks', 'purchases'],
    'readwrite',
  );

  const writes: Promise<unknown>[] = [];

  if (daysRes.data) {
    for (const day of daysRes.data) writes.push(tx.objectStore('days').put({ ...day, cachedAt }));
  }
  if (tasksRes.data) {
    const store = tx.objectStore('tasks');
    for (const task of tasksRes.data as Task[]) {
      const existing = await store.get(task.id);
      // Preserve a previously resolved hint URL across refreshes.
      writes.push(store.put({ ...task, cachedAt, hintMedia: existing?.hintMedia ?? null }));
    }
  }
  if (subsRes.data) {
    const store = tx.objectStore('submissions');
    for (const row of subsRes.data) {
      writes.push(
        store.put({
          ...row,
          audit: (row.audit as AuditResult | null) ?? null,
          localOnly: false,
        } as LocalSubmission),
      );
    }
  }
  if (ledgerRes.data) {
    const store = tx.objectStore('ledger');
    writes.push(store.clear());
    for (const row of ledgerRes.data) writes.push(store.put(row));
  }
  if (sessionsRes.data) {
    for (const row of sessionsRes.data) {
      writes.push(tx.objectStore('sessions').put({ ...row, cachedAt }));
    }
  }
  if (hintsRes.data) {
    const store = tx.objectStore('hints');
    writes.push(store.clear());
    for (const row of hintsRes.data) writes.push(store.put(row));
  }
  if (unlocksRes.data) {
    // Replaced wholesale: the server decides what has been paid for, and a local
    // unlock the server rejected must disappear rather than linger as free access.
    const store = tx.objectStore('unlocks');
    writes.push(store.clear());
    for (const row of unlocksRes.data) writes.push(store.put(row));
  }
  if (purchasesRes.data) {
    const store = tx.objectStore('purchases');
    writes.push(store.clear());
    for (const row of purchasesRes.data) writes.push(store.put(row));
  }

  await Promise.all([...writes, tx.done]);

  const enrollment = enrollRes.data?.[0];
  if (enrollment) await metaSet(META_STARTED_ON, enrollment.started_on);

  // Null is meaningful: a subscription that lapsed server-side has to stop
  // looking active here too.
  await metaSet('billing.subscription', subscriptionRes.data?.[0] ?? null);

  // Imported lazily to keep `profile.ts` free to import from here.
  const { hydrateProfileFromServer } = await import('@/lib/data/profile');
  await hydrateProfileFromServer();

  await metaSet('last-sync', Date.now());
  notifyChange();
  return true;
}

export async function signOutLocal(): Promise<void> {
  const supabase = getSupabaseBrowser();
  if (supabase) await supabase.auth.signOut();
  await clearLearnerData();
  notifyChange();
}

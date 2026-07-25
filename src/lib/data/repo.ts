'use client';

import {
  clearLearnerData,
  getDb,
  metaGet,
  metaSet,
  type CachedTask,
  type LocalSubmission,
  type QueuedBlob,
} from '@/lib/offline/db';
import { enqueue } from '@/lib/offline/outbox';
import { getSupabaseBrowser } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/env';
import { getDeviceId, uuid } from '@/lib/utils';
import type {
  AuditResult,
  CreditLedgerEntry,
  DayOneResult,
  HintMedia,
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
  DAY_ONE_SOLUTION,
  DEMO_DAYS,
  DEMO_SESSIONS,
  DEMO_SPRINT,
  DEMO_TASKS,
  HINT_TITLES,
  SIGNUP_GRANT,
  SPRINT_ID,
} from '@/lib/data/content';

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
const SEED_VERSION = 3;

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

  const seeded = await metaGet<number>(META_SEEDED);
  if (seeded === SEED_VERSION) return;

  const tx = db.transaction(['days', 'tasks'], 'readwrite');
  const dayStore = tx.objectStore('days');
  const taskStore = tx.objectStore('tasks');
  const cachedAt = Date.now();

  await Promise.all([
    ...DEMO_DAYS.map((day) => dayStore.put({ ...day, cachedAt })),
    ...DEMO_TASKS.map((task) => taskStore.put({ ...task, cachedAt })),
    tx.done,
  ]);

  // A brand-new learner would see 13 locked days, which shows nothing. Backdate
  // the local enrolment so the tracker demonstrates both states honestly.
  if (!(await metaGet<string>(META_STARTED_ON))) {
    await metaSet(META_STARTED_ON, todayMinus(isSupabaseConfigured ? 0 : 3));
  }

  if (!isSupabaseConfigured && (await getLedger()).length === 0) {
    await creditLocal(SIGNUP_GRANT, 'signup_grant', 'رصيد ترحيبي', 'signup:local');
  }

  await metaSet(META_SEEDED, SEED_VERSION);
  notifyChange();
}

export function getSprint() {
  return DEMO_SPRINT;
}

/* -------------------------------------------------------------------------- */
/* Reads                                                                      */
/* -------------------------------------------------------------------------- */

export async function getDays(): Promise<SprintDay[]> {
  const db = await getDb();
  if (!db) return DEMO_DAYS;
  const rows = await db.getAll('days');
  if (rows.length === 0) return DEMO_DAYS;
  return rows.sort((a, b) => a.day_number - b.day_number);
}

export async function getTasks(): Promise<CachedTask[]> {
  const db = await getDb();
  const fallback = DEMO_TASKS.map((t) => ({ ...t, cachedAt: 0 }));
  if (!db) return fallback;
  const rows = await db.getAll('tasks');
  if (rows.length === 0) return fallback;
  return rows.sort((a, b) => a.order_index - b.order_index);
}

export async function getTask(taskId: string): Promise<CachedTask | null> {
  const db = await getDb();
  if (!db) {
    const local = DEMO_TASKS.find((t) => t.id === taskId);
    return local ? { ...local, cachedAt: 0 } : null;
  }
  const row = await db.get('tasks', taskId);
  if (row) return row;
  const local = DEMO_TASKS.find((t) => t.id === taskId);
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

export async function getHintUnlocks(): Promise<Set<string>> {
  const db = await getDb();
  if (!db) return new Set();
  const rows = await db.getAll('hints');
  return new Set(rows.map((r) => r.task_id));
}

export async function getLedger(): Promise<CreditLedgerEntry[]> {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.getAll('ledger');
  return rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export interface CreditsSummary {
  balance: number;
  lifetimeEarned: number;
  lifetimeSpent: number;
  recent: CreditLedgerEntry[];
}

export async function getCredits(): Promise<CreditsSummary> {
  const ledger = await getLedger();
  let earned = 0;
  let spent = 0;
  for (const entry of ledger) {
    if (entry.delta > 0) earned += entry.delta;
    else spent += -entry.delta;
  }
  return {
    balance: earned - spent,
    lifetimeEarned: earned,
    lifetimeSpent: spent,
    recent: ledger.slice(0, 12),
  };
}

export async function getSessions(): Promise<ReviewSession[]> {
  const db = await getDb();
  if (!db) return DEMO_SESSIONS;
  const rows = await db.getAll('sessions');
  const source: ReviewSession[] = rows.length > 0 ? rows : DEMO_SESSIONS;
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
  unlocked: boolean;
  rows: SprintBoardRow[];
  completedCount: number;
  totalCount: number;
  creditsAvailable: number;
}

export interface Board {
  days: BoardDay[];
  startedOn: string;
  currentDay: number;
  completedTasks: number;
  totalTasks: number;
  streak: number;
  creditsEarnedFromTasks: number;
}

export async function getBoard(): Promise<Board> {
  const [days, tasks, submissions, hints] = await Promise.all([
    getDays(),
    getTasks(),
    getSubmissions(),
    getHintUnlocks(),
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
  let creditsEarnedFromTasks = 0;

  const boardDays: BoardDay[] = days.map((day) => {
    const unlocked = computeUnlocked(day, startedOn, submissionsByTask, tasksByDay, days);
    const dayTasks = tasksByDay.get(day.id) ?? [];

    const rows: SprintBoardRow[] = dayTasks.map((task) => {
      const submission = submissionsByTask.get(task.id) ?? null;
      const isDone = submission ? doneStates.includes(submission.status) : false;
      if (isDone) {
        completedTasks += 1;
        creditsEarnedFromTasks += task.credit_reward;
      }
      return {
        sprint_id: SPRINT_ID,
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
        credit_reward: task.credit_reward,
        hint_cost: task.hint_cost,
        tool_slug: task.tool_slug,
        requires_upload: task.requires_upload,
        is_day_one_shock: task.is_day_one_shock,
        submission_id: submission?.id ?? null,
        submission_status: submission?.status ?? null,
        sync_status: submission?.sync_status ?? null,
        score: submission?.score ?? null,
        submitted_at: submission?.submitted_at ?? null,
        hint_unlocked: hints.has(task.id),
        unlocked,
      };
    });

    const completedCount = rows.filter(
      (r) => r.submission_status && doneStates.includes(r.submission_status),
    ).length;

    return {
      day,
      unlocked,
      rows,
      completedCount,
      totalCount: rows.length,
      creditsAvailable: rows.reduce((sum, r) => sum + r.credit_reward, 0),
    };
  });

  const lastUnlocked = [...boardDays].reverse().find((d) => d.unlocked);

  return {
    days: boardDays,
    startedOn,
    currentDay: lastUnlocked?.day.day_number ?? 1,
    completedTasks,
    totalTasks: boardDays.reduce((sum, d) => sum + d.totalCount, 0),
    streak: computeStreak(submissions),
    creditsEarnedFromTasks,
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
/* Credits (local ledger)                                                     */
/* -------------------------------------------------------------------------- */

async function creditLocal(
  delta: number,
  reason: CreditLedgerEntry['reason'],
  note: string | null,
  idempotencyKey: string,
): Promise<void> {
  const db = await getDb();
  if (!db) return;

  const existing = await db.getAll('ledger');
  if (existing.some((e) => e.idempotency_key === idempotencyKey)) return;

  const balance = existing.reduce((sum, e) => sum + e.delta, 0);

  await db.put('ledger', {
    id: uuid(),
    user_id: (await metaGet<string>('user.id')) ?? 'local',
    delta,
    reason,
    ref_type: null,
    ref_id: null,
    balance_after: balance + delta,
    note,
    idempotency_key: idempotencyKey,
    created_at: new Date().toISOString(),
  });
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
      notes: next.notes,
      self_review: next.self_review,
      response: next.response,
      device_id: next.device_id,
      client_at: next.client_created_at,
    },
  });

  // Reward locally so the credits chip moves instantly; the server ledger
  // (idempotent on the same logical key) becomes the truth after sync.
  if (becomingSubmitted && (input.status === 'submitted' || input.status === 'in_review')) {
    const task = await getTask(input.taskId);
    if (task && task.credit_reward > 0) {
      await creditLocal(
        task.credit_reward,
        'task_completed',
        task.title,
        `task_completed:${task.id}`,
      );
    }
    await enqueue({
      kind: 'audit.request',
      groupKey: next.client_uuid,
      payload: { client_uuid: next.client_uuid, task_id: next.task_id },
    });
  }

  notifyChange();
  return next;
}

/** Queues files for upload; they are stored as blobs until the network returns. */
export async function queueFiles(taskId: string, files: File[]): Promise<LocalSubmission> {
  const db = await getDb();
  const submission = await ensureDraft(taskId);
  const userId = (await metaGet<string>('user.id')) ?? 'local';
  const queued: QueuedBlob[] = [];
  const descriptors: SubmissionFile[] = [];

  for (const file of files) {
    const id = uuid();
    const safeName = file.name.replace(/[^\w.\-؀-ۿ]+/g, '_');
    const storagePath = `${userId}/${taskId}/${id}-${safeName}`;
    queued.push({
      id,
      clientUuid: submission.client_uuid,
      taskId,
      name: file.name,
      mime: file.type || 'application/octet-stream',
      size: file.size,
      storagePath,
      blob: file,
      createdAt: Date.now(),
      uploaded: false,
    });
    descriptors.push({
      storage_path: storagePath,
      name: file.name,
      size: file.size,
      mime: file.type || 'application/octet-stream',
      captured_at: new Date().toISOString(),
    });
  }

  const next: LocalSubmission = {
    ...submission,
    files: [...submission.files, ...descriptors],
    sync_status: 'pending',
    updated_at: new Date().toISOString(),
  };

  if (db) {
    const tx = db.transaction(['submissions', 'blobs'], 'readwrite');
    await Promise.all([
      tx.objectStore('submissions').put(next),
      ...queued.map((q) => tx.objectStore('blobs').put(q)),
      tx.done,
    ]);
  }

  for (const q of queued) {
    await enqueue({
      kind: 'submission.file',
      groupKey: submission.client_uuid,
      payload: { blob_id: q.id, storage_path: q.storagePath },
    });
  }

  notifyChange();
  return next;
}

export async function removeQueuedFile(taskId: string, storagePath: string): Promise<void> {
  const db = await getDb();
  const submission = await getSubmissionForTask(taskId);
  if (!db || !submission) return;

  const blobs = await db.getAllFromIndex('blobs', 'by_client_uuid', submission.client_uuid);
  const match = blobs.find((b) => b.storagePath === storagePath);

  const tx = db.transaction(['submissions', 'blobs'], 'readwrite');
  await Promise.all([
    tx.objectStore('submissions').put({
      ...submission,
      files: submission.files.filter((f) => f.storage_path !== storagePath),
      updated_at: new Date().toISOString(),
    }),
    match ? tx.objectStore('blobs').delete(match.id) : Promise.resolve(),
    tx.done,
  ]);

  notifyChange();
}

export async function getQueuedBlobUrl(storagePath: string): Promise<string | null> {
  const db = await getDb();
  if (!db) return null;
  const all = await db.getAll('blobs');
  const match = all.find((b) => b.storagePath === storagePath);
  if (!match) return null;
  return URL.createObjectURL(match.blob);
}

/* -------------------------------------------------------------------------- */
/* Hints                                                                      */
/* -------------------------------------------------------------------------- */

export interface HintState {
  unlocked: boolean;
  cost: number;
  media: HintMedia | null;
  title: string;
  affordable: boolean;
}

export async function getHintState(taskId: string): Promise<HintState> {
  const [task, unlocks, credits] = await Promise.all([
    getTask(taskId),
    getHintUnlocks(),
    getCredits(),
  ]);
  const cost = task?.hint_cost ?? 0;
  const unlocked = unlocks.has(taskId);
  const slug = task?.tool_slug ?? '';

  return {
    unlocked,
    cost,
    affordable: credits.balance >= cost,
    title: HINT_TITLES[slug] ?? 'شرح الأداة',
    media: unlocked ? await resolveHintMedia(taskId) : null,
  };
}

/**
 * Hint media resolution. With a live project the signed URL comes from the
 * server; offline we fall back to the locally cached descriptor so a hint that
 * was already paid for stays watchable on a plane.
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

export async function unlockHint(taskId: string): Promise<{ ok: boolean; reason?: string }> {
  const [task, credits, unlocks] = await Promise.all([
    getTask(taskId),
    getCredits(),
    getHintUnlocks(),
  ]);
  if (!task) return { ok: false, reason: 'المهمة غير موجودة' };
  if (unlocks.has(taskId)) return { ok: true };
  if (credits.balance < task.hint_cost) {
    return { ok: false, reason: 'رصيد الكريدت لا يكفي' };
  }

  const db = await getDb();
  if (db) {
    await db.put('hints', {
      task_id: taskId,
      credits_paid: task.hint_cost,
      unlocked_at: new Date().toISOString(),
    });
  }

  if (task.hint_cost > 0) {
    await creditLocal(-task.hint_cost, 'hint_unlock', task.title, `hint:${taskId}`);
  }

  await enqueue({
    kind: 'hint.unlock',
    groupKey: `hint:${taskId}`,
    payload: { task_id: taskId },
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

  // Authoritative path: the server holds the answer key and pays the bonus.
  if (supabase && navigator.onLine) {
    const clientUuid = (await getSubmissionForTask(taskId))?.client_uuid ?? uuid();
    const { data, error } = await supabase.rpc('complete_day_one', {
      p_task_id: taskId,
      p_client_uuid: clientUuid,
      p_answer: { answer },
      p_elapsed_ms: elapsedMs,
    });
    if (!error && data) {
      await applyDayOneLocally(taskId, answer, elapsedMs, data.correct, data.credits_awarded);
      return data;
    }
  }

  // Offline / demo path: grade against the bundled key.
  const correct = answer === DAY_ONE_SOLUTION.answer;
  const awarded = correct ? (elapsedMs <= 20000 ? 75 : 50) : 20;
  await applyDayOneLocally(taskId, answer, elapsedMs, correct, awarded);
  const credits = await getCredits();

  return {
    submission_id: (await getSubmissionForTask(taskId))?.id ?? uuid(),
    credits_awarded: awarded,
    balance: credits.balance,
    correct,
    elapsed_ms: elapsedMs,
    explanation: DAY_ONE_SOLUTION.explanation,
  };
}

async function applyDayOneLocally(
  taskId: string,
  answer: string,
  elapsedMs: number,
  correct: boolean,
  awarded: number,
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

  await creditLocal(awarded, 'day_one_shock', 'مهمة اليوم الأول', `day_one:${taskId}`);
  await metaSet('onboarding.completed', true);
  await metaSet('day_one.result', { correct, elapsedMs, awarded });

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
  return metaGet<{ correct: boolean; elapsedMs: number; awarded: number }>('day_one.result');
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

  const [daysRes, tasksRes, subsRes, ledgerRes, sessionsRes, hintsRes, enrollRes] =
    await Promise.all([
      supabase.from('sprint_days').select('*').order('day_number'),
      supabase.from('tasks').select('*').order('order_index'),
      supabase.from('submissions').select('*').eq('user_id', user.id),
      supabase.from('credit_ledger').select('*').eq('user_id', user.id),
      supabase.from('review_sessions').select('*').order('starts_at'),
      supabase.from('hint_unlocks').select('*').eq('user_id', user.id),
      supabase.from('enrollments').select('*').eq('user_id', user.id).limit(1),
    ]);

  const cachedAt = Date.now();
  const tx = db.transaction(
    ['days', 'tasks', 'submissions', 'ledger', 'sessions', 'hints'],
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
    for (const row of hintsRes.data) {
      writes.push(
        tx.objectStore('hints').put({
          task_id: row.task_id,
          credits_paid: row.credits_paid,
          unlocked_at: row.unlocked_at,
        }),
      );
    }
  }

  await Promise.all([...writes, tx.done]);

  const enrollment = enrollRes.data?.[0];
  if (enrollment) await metaSet(META_STARTED_ON, enrollment.started_on);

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

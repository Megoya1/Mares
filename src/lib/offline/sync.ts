'use client';

import { getDb, metaSet, type OutboxEntry } from '@/lib/offline/db';
import { claimDueEntries, markDone, markFailure, setStatus } from '@/lib/offline/outbox';
import { getSupabaseBrowser } from '@/lib/supabase/client';
import { notifyChange } from '@/lib/data/repo';
import { isSupabaseConfigured } from '@/lib/env';
import type { SubmissionState } from '@/types/database';

/**
 * Sync engine.
 *
 * Drains the outbox whenever the app is online and a Supabase project is
 * configured. Every handler is idempotent, because an entry can be attempted
 * more than once (tab closed mid-flight, 500 from the edge, token refresh race).
 *
 * In demo mode there is nothing to reconcile against, so the engine parks the
 * queue as "local only" instead of burning retries — the UI reports this
 * honestly rather than pretending work has been uploaded.
 */

export type SyncPhase = 'idle' | 'syncing' | 'offline' | 'local-only' | 'error';

export interface SyncSnapshot {
  phase: SyncPhase;
  pending: number;
  failed: number;
  lastSyncedAt: number | null;
  lastError: string | null;
}

let running = false;
let snapshot: SyncSnapshot = {
  phase: 'idle',
  pending: 0,
  failed: 0,
  lastSyncedAt: null,
  lastError: null,
};

const watchers = new Set<(s: SyncSnapshot) => void>();

export function watchSync(fn: (s: SyncSnapshot) => void): () => void {
  watchers.add(fn);
  fn(snapshot);
  return () => watchers.delete(fn);
}

function publish(patch: Partial<SyncSnapshot>) {
  snapshot = { ...snapshot, ...patch };
  for (const fn of watchers) fn(snapshot);
}

export function getSyncSnapshot(): SyncSnapshot {
  return snapshot;
}

async function refreshCounters() {
  const db = await getDb();
  if (!db) return;
  const rows = await db.getAll('outbox');
  publish({
    pending: rows.filter((r) => r.status === 'pending' || r.status === 'syncing').length,
    failed: rows.filter((r) => r.status === 'failed').length,
  });
}

/* -------------------------------------------------------------------------- */
/* Handlers                                                                   */
/* -------------------------------------------------------------------------- */

async function handleFileUpload(entry: OutboxEntry): Promise<void> {
  const db = await getDb();
  const supabase = getSupabaseBrowser();
  if (!db || !supabase) throw new Error('offline');

  const blobId = String(entry.payload.blob_id ?? '');
  const queued = await db.get('blobs', blobId);
  if (!queued) return; // The learner removed the file before it uploaded.
  if (queued.uploaded) return;

  const { error } = await supabase.storage
    .from('submissions')
    .upload(queued.storagePath, queued.blob, {
      contentType: queued.mime,
      upsert: true,
    });

  // A duplicate path means a previous attempt actually succeeded.
  if (error && !/(already exists|duplicate)/i.test(error.message)) {
    throw new Error(error.message);
  }

  await db.put('blobs', { ...queued, uploaded: true });
}

async function handleSubmissionUpsert(entry: OutboxEntry): Promise<void> {
  const supabase = getSupabaseBrowser();
  const db = await getDb();
  if (!supabase || !db) throw new Error('offline');

  const clientUuid = String(entry.payload.client_uuid ?? '');
  const local = await db.get('submissions', clientUuid);

  const { data, error } = await supabase.rpc('upsert_submission', {
    p_client_uuid: clientUuid,
    p_task_id: String(entry.payload.task_id ?? ''),
    p_status: entry.payload.status as SubmissionState,
    p_notes: (entry.payload.notes as string | null) ?? null,
    // The authoritative file list is whatever actually made it to storage.
    p_files: local?.files ?? [],
    p_response: (entry.payload.response as Record<string, unknown>) ?? {},
    p_self_review: (entry.payload.self_review as Record<string, unknown>) ?? {},
    p_device_id: (entry.payload.device_id as string | null) ?? null,
    p_client_at: (entry.payload.client_at as string) ?? new Date().toISOString(),
  });

  if (error) throw new Error(error.message);

  if (data && local) {
    await db.put('submissions', {
      ...local,
      ...data,
      files: data.files ?? local.files,
      sync_status: 'synced',
      sync_error: null,
      localOnly: false,
    });
  }
}

async function handleDayOne(entry: OutboxEntry): Promise<void> {
  const supabase = getSupabaseBrowser();
  if (!supabase) throw new Error('offline');

  const { error } = await supabase.rpc('complete_day_one', {
    p_task_id: String(entry.payload.task_id ?? ''),
    p_client_uuid: String(entry.payload.client_uuid ?? ''),
    p_answer: { answer: String(entry.payload.answer ?? '') },
    p_elapsed_ms: Number(entry.payload.elapsed_ms ?? 0),
  });
  if (error) throw new Error(error.message);
}

async function handleHintUnlock(entry: OutboxEntry): Promise<void> {
  const supabase = getSupabaseBrowser();
  if (!supabase) throw new Error('offline');

  const { error } = await supabase.rpc('unlock_hint', {
    p_task_id: String(entry.payload.task_id ?? ''),
  });
  // Already unlocked, or the balance was spent on another device: not retryable.
  if (error && !/INSUFFICIENT_CREDITS|duplicate/i.test(error.message)) {
    throw new Error(error.message);
  }
}

async function handleRsvp(entry: OutboxEntry): Promise<void> {
  const supabase = getSupabaseBrowser();
  if (!supabase) throw new Error('offline');

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('unauthenticated');

  const { error } = await supabase.from('review_rsvps').upsert(
    {
      session_id: String(entry.payload.session_id ?? ''),
      user_id: user.id,
      status: entry.payload.status as 'going' | 'maybe' | 'declined',
      submission_id: (entry.payload.submission_id as string | null) ?? null,
      question: (entry.payload.question as string | null) ?? null,
    },
    { onConflict: 'session_id,user_id' },
  );
  if (error) throw new Error(error.message);
}

async function handlePortfolioSave(entry: OutboxEntry): Promise<void> {
  const supabase = getSupabaseBrowser();
  if (!supabase) throw new Error('offline');

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('unauthenticated');

  const { data: portfolio, error } = await supabase
    .from('portfolios')
    .upsert(
      {
        user_id: user.id,
        slug: String(entry.payload.slug ?? 'case-study'),
        title: String(entry.payload.title ?? 'دراسة حالة'),
        headline: (entry.payload.headline as string | null) ?? null,
        bio: (entry.payload.bio as string | null) ?? null,
        accent: String(entry.payload.accent ?? 'brand'),
        is_public: Boolean(entry.payload.is_public),
        watermark: entry.payload.watermark !== false,
        published_at: (entry.payload.published_at as string | null) ?? null,
      },
      { onConflict: 'user_id,slug' },
    )
    .select()
    .single();

  if (error) throw new Error(error.message);

  const items = (entry.payload.items as { submission_id: string; order_index: number }[]) ?? [];
  if (portfolio && items.length > 0) {
    const { error: itemsError } = await supabase.from('portfolio_items').upsert(
      items.map((item, index) => ({
        portfolio_id: portfolio.id,
        submission_id: item.submission_id,
        order_index: item.order_index ?? index,
      })),
      { onConflict: 'portfolio_id,submission_id' },
    );
    if (itemsError) throw new Error(itemsError.message);
  }
}

/**
 * Requests a Gemini micro-audit. Best-effort: a missing endpoint (static export)
 * or a disabled key must never block the submission itself, so a 404/501 is
 * treated as "done, nothing to do".
 */
async function handleAuditRequest(entry: OutboxEntry): Promise<void> {
  const db = await getDb();
  if (!db) return;

  const clientUuid = String(entry.payload.client_uuid ?? '');
  const local = await db.get('submissions', clientUuid);
  if (!local) return;

  const supabase = getSupabaseBrowser();
  const token = supabase ? (await supabase.auth.getSession()).data.session?.access_token : null;

  let response: Response;
  try {
    response = await fetch('/api/audit', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ task_id: local.task_id, client_uuid: clientUuid }),
    });
  } catch {
    throw new Error('audit endpoint unreachable');
  }

  if (response.status === 404 || response.status === 501) {
    await db.put('submissions', { ...local, audit_status: 'none' });
    return;
  }
  if (!response.ok) {
    throw new Error(`audit failed with ${response.status}`);
  }

  const payload = (await response.json()) as { audit?: unknown; model?: string };
  if (payload.audit) {
    await db.put('submissions', {
      ...local,
      audit: payload.audit as never,
      audit_status: 'complete',
      audit_model: payload.model ?? null,
      audited_at: new Date().toISOString(),
    });
  }
}

const HANDLERS: Record<OutboxEntry['kind'], (entry: OutboxEntry) => Promise<void>> = {
  'submission.file': handleFileUpload,
  'submission.upsert': handleSubmissionUpsert,
  'dayOne.complete': handleDayOne,
  'hint.unlock': handleHintUnlock,
  'rsvp.set': handleRsvp,
  'portfolio.save': handlePortfolioSave,
  'audit.request': handleAuditRequest,
};

/* -------------------------------------------------------------------------- */
/* Drain                                                                      */
/* -------------------------------------------------------------------------- */

export async function syncNow(): Promise<SyncSnapshot> {
  await refreshCounters();

  if (!isSupabaseConfigured) {
    publish({ phase: 'local-only' });
    return snapshot;
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    publish({ phase: 'offline' });
    return snapshot;
  }
  if (running) return snapshot;

  running = true;
  publish({ phase: 'syncing', lastError: null });

  try {
    const due = await claimDueEntries();

    // Group ordering matters: files before the row that references them.
    const groups = new Map<string, OutboxEntry[]>();
    for (const entry of due) {
      const bucket = groups.get(entry.groupKey);
      if (bucket) bucket.push(entry);
      else groups.set(entry.groupKey, [entry]);
    }

    for (const bucket of groups.values()) {
      bucket.sort((a, b) => a.createdAt - b.createdAt);
      for (const entry of bucket) {
        try {
          await setStatus(entry.id, 'syncing');
          await HANDLERS[entry.kind](entry);
          await markDone(entry.id);
        } catch (error) {
          const message = error instanceof Error ? error.message : 'unknown error';
          await markFailure(entry.id, message);
          publish({ lastError: message });
          // Stop this group: later entries depend on this one landing.
          break;
        }
      }
    }

    await metaSet('last-sync', Date.now());
    await refreshCounters();
    publish({
      phase: snapshot.failed > 0 ? 'error' : 'idle',
      lastSyncedAt: Date.now(),
    });
    notifyChange();
  } finally {
    running = false;
  }

  return snapshot;
}

/* -------------------------------------------------------------------------- */
/* Engine lifecycle                                                           */
/* -------------------------------------------------------------------------- */

let started = false;
let timer: ReturnType<typeof setInterval> | null = null;

export function startSyncEngine(): () => void {
  if (typeof window === 'undefined' || started) return () => {};
  started = true;

  const onOnline = () => {
    void syncNow();
  };
  const onOffline = () => publish({ phase: 'offline' });
  const onVisible = () => {
    if (document.visibilityState === 'visible') void syncNow();
  };
  const onSwMessage = (event: MessageEvent) => {
    if ((event.data as { type?: string } | null)?.type === 'design-os:drain-outbox') {
      void syncNow();
    }
  };

  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);
  document.addEventListener('visibilitychange', onVisible);
  navigator.serviceWorker?.addEventListener('message', onSwMessage);

  // A slow trickle catches entries whose backoff expired while the tab sat idle.
  timer = setInterval(() => void syncNow(), 45_000);

  void syncNow();

  return () => {
    window.removeEventListener('online', onOnline);
    window.removeEventListener('offline', onOffline);
    document.removeEventListener('visibilitychange', onVisible);
    navigator.serviceWorker?.removeEventListener('message', onSwMessage);
    if (timer) clearInterval(timer);
    started = false;
  };
}

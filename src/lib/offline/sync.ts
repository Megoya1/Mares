'use client';

import { getDb, metaSet, type OutboxEntry } from '@/lib/offline/db';
import { claimDueEntries, markDone, markFailure, setStatus } from '@/lib/offline/outbox';
import { getSupabaseBrowser } from '@/lib/supabase/client';
import { notifyChange } from '@/lib/data/repo';
import { isSupabaseConfigured } from '@/lib/env';
import type { SubmissionState } from '@/types/database';

/**
 * Write queue drain.
 *
 * This is retry logic, not an offline mode. Mutations are small JSON documents
 * that land locally first and replay through the network as it allows, so a
 * submission is not lost to a timeout on hotel wifi. Files no longer pass
 * through here — they upload directly, with their own progress and their own
 * retry, because holding design files in the browser to upload later cost far
 * more in storage and support than it ever returned.
 *
 * Every handler is idempotent, because an entry can be attempted more than once
 * (tab closed mid-flight, 500 from the edge, token refresh race).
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

async function handleHintReveal(entry: OutboxEntry): Promise<void> {
  const supabase = getSupabaseBrowser();
  if (!supabase) throw new Error('offline');

  const { error } = await supabase.rpc('reveal_hint', {
    p_task_id: String(entry.payload.task_id ?? ''),
    p_before_attempt: Boolean(entry.payload.before_attempt),
  });
  // Already revealed is the expected outcome of a replay, not a failure.
  if (error && !/duplicate|already/i.test(error.message)) {
    throw new Error(error.message);
  }
}

/**
 * Buys a challenge server-side.
 *
 * The client already debited its local ledger so the UI could move, but the
 * server is the authority: `unlock_challenge` re-checks the balance under a row
 * lock and re-derives the price from the `tasks` table, so a tampered client
 * cannot buy a 130-credit brief for nothing. A refusal is terminal — retrying it
 * would only fail identically — and `refreshFromServer` then pulls the real
 * ledger back over the optimistic one.
 */
async function handleChallengeUnlock(entry: OutboxEntry): Promise<void> {
  const supabase = getSupabaseBrowser();
  if (!supabase) throw new Error('offline');

  const { error } = await supabase.rpc('unlock_challenge', {
    p_task_id: String(entry.payload.task_id ?? ''),
  });
  if (error && !/INSUFFICIENT_CREDITS|duplicate|already/i.test(error.message)) {
    throw new Error(error.message);
  }
}

/**
 * Files a receipt.
 *
 * Never a grant: money is settled by the gateway's server-to-server callback,
 * and this only reconciles the row the client already knows about. Credits are
 * granted by the database, from the callback, or not at all — a browser must
 * never be able to talk its own balance upwards.
 */
async function handlePurchaseRecord(entry: OutboxEntry): Promise<void> {
  const supabase = getSupabaseBrowser();
  if (!supabase) throw new Error('offline');

  const { error } = await supabase.from('purchases').upsert(
    {
      id: String(entry.payload.id ?? ''),
      kind: entry.payload.kind as 'subscription' | 'pack',
      item: String(entry.payload.item ?? ''),
      credits: Number(entry.payload.credits ?? 0),
      amount_minor: Number(entry.payload.amount_minor ?? 0),
      currency: 'SAR',
      status: entry.payload.status as 'pending' | 'paid' | 'failed' | 'refunded',
      provider: String(entry.payload.provider ?? 'demo'),
      provider_ref: (entry.payload.provider_ref as string | null) ?? null,
      idempotency_key: String(entry.payload.idempotency_key ?? ''),
    },
    { onConflict: 'idempotency_key' },
  );
  if (error) throw new Error(error.message);
}

async function handleSubscriptionSave(entry: OutboxEntry): Promise<void> {
  const supabase = getSupabaseBrowser();
  if (!supabase) throw new Error('offline');

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('unauthenticated');

  // Only the learner's own intent is writable here — RLS blocks the plan, the
  // period and the status, which belong to the gateway callback.
  const { error } = await supabase
    .from('subscriptions')
    .update({ cancel_at_period_end: Boolean(entry.payload.cancel_at_period_end) })
    .eq('user_id', user.id);
  if (error) throw new Error(error.message);
}

async function handleProfileSave(entry: OutboxEntry): Promise<void> {
  const supabase = getSupabaseBrowser();
  if (!supabase) throw new Error('offline');

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('unauthenticated');

  const { error } = await supabase
    .from('profiles')
    .update({
      full_name: (entry.payload.full_name as string | null) ?? null,
      handle: (entry.payload.handle as string | null) ?? null,
      headline: (entry.payload.headline as string | null) ?? null,
      bio: (entry.payload.bio as string | null) ?? null,
      city: (entry.payload.city as string | null) ?? null,
      links: (entry.payload.links as Record<string, string>) ?? {},
      avatar_url: (entry.payload.avatar_url as string | null) ?? null,
    })
    .eq('id', user.id);

  // A taken handle is the learner's problem to fix, not something to retry.
  if (error && !/duplicate key|unique/i.test(error.message)) {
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
  'submission.upsert': handleSubmissionUpsert,
  'dayOne.complete': handleDayOne,
  'hint.reveal': handleHintReveal,
  'challenge.unlock': handleChallengeUnlock,
  'purchase.record': handlePurchaseRecord,
  'subscription.save': handleSubscriptionSave,
  'profile.save': handleProfileSave,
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

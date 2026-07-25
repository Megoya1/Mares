'use client';

import { getDb, type OutboxEntry, type OutboxKind, type OutboxStatus } from '@/lib/offline/db';
import { uuid } from '@/lib/utils';

/**
 * Durable mutation queue.
 *
 * Every write the learner makes becomes an entry here before it is attempted.
 * Entries are drained in insertion order within a `groupKey` so that, for
 * example, file uploads always land before the submission row that references
 * them. Retries use exponential backoff capped at 5 minutes; after 8 failures
 * an entry is parked as `failed` and surfaced in the sync panel rather than
 * retried forever.
 */

const MAX_ATTEMPTS = 8;
const BASE_DELAY_MS = 2_000;
const MAX_DELAY_MS = 300_000;

export function backoffDelay(attempts: number): number {
  return Math.min(BASE_DELAY_MS * 2 ** attempts, MAX_DELAY_MS);
}

export async function enqueue(input: {
  kind: OutboxKind;
  groupKey: string;
  payload: Record<string, unknown>;
}): Promise<OutboxEntry | null> {
  const db = await getDb();
  if (!db) return null;

  const entry: OutboxEntry = {
    id: uuid(),
    kind: input.kind,
    payload: input.payload,
    groupKey: input.groupKey,
    status: 'pending',
    attempts: 0,
    createdAt: Date.now(),
    nextAttemptAt: Date.now(),
  };

  // Collapse consecutive updates to the same logical row: a learner typing in
  // the notes field should not create 40 queue entries.
  if (input.kind === 'submission.upsert' || input.kind === 'portfolio.save' || input.kind === 'rsvp.set') {
    const existing = await db.getAllFromIndex('outbox', 'by_group', input.groupKey);
    const supersedable = existing.filter((e) => e.kind === input.kind && e.status === 'pending');
    for (const stale of supersedable) {
      await db.delete('outbox', stale.id);
    }
  }

  await db.put('outbox', entry);
  requestBackgroundSync();
  return entry;
}

export async function listOutbox(): Promise<OutboxEntry[]> {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.getAll('outbox');
  return rows.sort((a, b) => a.createdAt - b.createdAt);
}

export async function pendingCount(): Promise<number> {
  const rows = await listOutbox();
  return rows.filter((r) => r.status === 'pending' || r.status === 'syncing').length;
}

export async function failedCount(): Promise<number> {
  const rows = await listOutbox();
  return rows.filter((r) => r.status === 'failed').length;
}

export async function claimDueEntries(): Promise<OutboxEntry[]> {
  const rows = await listOutbox();
  const now = Date.now();
  return rows.filter((r) => r.status === 'pending' && r.nextAttemptAt <= now);
}

export async function setStatus(id: string, status: OutboxStatus, error?: string): Promise<void> {
  const db = await getDb();
  if (!db) return;
  const entry = await db.get('outbox', id);
  if (!entry) return;
  await db.put('outbox', { ...entry, status, lastError: error });
}

export async function markDone(id: string): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.delete('outbox', id);
}

export async function markFailure(id: string, error: string): Promise<void> {
  const db = await getDb();
  if (!db) return;
  const entry = await db.get('outbox', id);
  if (!entry) return;

  const attempts = entry.attempts + 1;
  const exhausted = attempts >= MAX_ATTEMPTS;

  await db.put('outbox', {
    ...entry,
    attempts,
    status: exhausted ? 'failed' : 'pending',
    lastError: error,
    nextAttemptAt: Date.now() + backoffDelay(attempts),
  });
}

/** Puts parked entries back in play — wired to the "retry" button. */
export async function retryFailed(): Promise<number> {
  const db = await getDb();
  if (!db) return 0;
  const rows = await db.getAll('outbox');
  const failed = rows.filter((r) => r.status === 'failed');
  for (const entry of failed) {
    await db.put('outbox', { ...entry, status: 'pending', attempts: 0, nextAttemptAt: Date.now() });
  }
  return failed.length;
}

export async function discardEntry(id: string): Promise<void> {
  await markDone(id);
}

/**
 * Asks the service worker to finish the drain even if the tab closes. Falls back
 * silently on browsers without Background Sync (Safari) — the in-page engine
 * still runs on the next visit.
 */
export function requestBackgroundSync(): void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;

  navigator.serviceWorker.ready
    .then(async (registration) => {
      const withSync = registration as ServiceWorkerRegistration & {
        sync?: { register: (tag: string) => Promise<void> };
      };
      if (withSync.sync) {
        await withSync.sync.register('design-os-outbox');
      }
    })
    .catch(() => {
      /* Background Sync unavailable — nothing to do. */
    });
}

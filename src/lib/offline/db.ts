'use client';

import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  AuditResult,
  ChallengeUnlock,
  CreditLedgerEntry,
  HintReveal,
  Portfolio,
  PortfolioItem,
  Purchase,
  ReviewSession,
  SprintDay,
  Submission,
  Task,
} from '@/types/database';

/**
 * Local read cache.
 *
 * Every screen renders from IndexedDB and the network is a background refresh.
 * That is a *performance* decision, not an offline feature: the first paint
 * never waits on a round trip, a dropped request never blanks a screen, and
 * "demo mode" (no Supabase configured) is simply this cache with nothing to
 * reconcile against.
 *
 * The platform does **not** promise offline use. Media is not pre-cached, files
 * are not queued for later upload, and there is no background sync — those cost
 * real money in storage and support for a case that almost never comes up in a
 * design course. What survives is small: a write queue that retries JSON
 * mutations through a flaky connection, so a submitted brief is never lost to a
 * timeout. The server still dedupes on `client_uuid`.
 */

export const DB_NAME = 'design-os';
export const DB_VERSION = 2;

export type OutboxKind =
  | 'submission.upsert'
  | 'hint.reveal'
  | 'challenge.unlock'
  | 'purchase.record'
  | 'subscription.save'
  | 'profile.save'
  | 'dayOne.complete'
  | 'rsvp.set'
  | 'portfolio.save'
  | 'audit.request';

export type OutboxStatus = 'pending' | 'syncing' | 'failed' | 'done';

export interface OutboxEntry {
  id: string;
  kind: OutboxKind;
  /** Serialisable RPC arguments. Blobs live in the `blobs` store instead. */
  payload: Record<string, unknown>;
  /** Groups entries that must be applied in order (e.g. files then submit). */
  groupKey: string;
  status: OutboxStatus;
  attempts: number;
  lastError?: string;
  createdAt: number;
  nextAttemptAt: number;
}

export interface CachedTask extends Task {
  cachedAt: number;
  /** Memoised signed URL, so re-opening a tutorial does not re-sign it. */
  hintMedia?: { type: string; url: string; poster?: string; duration_seconds: number } | null;
}

export interface LocalSubmission
  extends Omit<Submission, 'user_id' | 'enrollment_id' | 'audit' | 'created_at' | 'updated_at'> {
  user_id: string | null;
  enrollment_id: string | null;
  audit: AuditResult | null;
  created_at: string;
  updated_at: string;
  /** Set when the row exists only on this device. */
  localOnly: boolean;
}

export interface MetaRecord {
  key: string;
  value: unknown;
  updatedAt: number;
}

interface DesignOsDB extends DBSchema {
  meta: { key: string; value: MetaRecord };
  days: { key: string; value: SprintDay & { cachedAt: number }; indexes: { by_sprint: string } };
  tasks: { key: string; value: CachedTask; indexes: { by_day: string } };
  submissions: {
    key: string; // client_uuid
    value: LocalSubmission;
    indexes: { by_task: string; by_status: string };
  };
  ledger: { key: string; value: CreditLedgerEntry };
  sessions: { key: string; value: ReviewSession & { cachedAt: number } };
  rsvps: { key: string; value: { session_id: string; status: string; submission_id: string | null; question: string | null } };
  hints: { key: string; value: HintReveal };
  unlocks: { key: string; value: ChallengeUnlock };
  purchases: { key: string; value: Purchase };
  portfolio: { key: string; value: Portfolio & { items: PortfolioItem[]; cachedAt: number } };
  outbox: { key: string; value: OutboxEntry; indexes: { by_status: string; by_group: string } };
}

let dbPromise: Promise<IDBPDatabase<DesignOsDB>> | null = null;

export function isIdbAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

export function getDb(): Promise<IDBPDatabase<DesignOsDB>> | null {
  if (!isIdbAvailable()) return null;
  if (dbPromise) return dbPromise;

  dbPromise = openDB<DesignOsDB>(DB_NAME, DB_VERSION, {
    upgrade(db, oldVersion) {
      /*
       * v1 → v2: the blob upload queue is gone (files now upload directly), and
       * `hints` changed shape when the tutorial stopped being a separate
       * purchase. Both are caches of server state, so dropping them is safe —
       * `refreshFromServer` refills them on the next connected load.
       */
      if (oldVersion < 2) {
        // Cast: `blobs` is gone from the schema type, but a v1 database on a
        // returning device still has the store and it has to be dropped by name.
        for (const name of ['blobs', 'hints']) {
          if (db.objectStoreNames.contains(name as 'hints')) {
            db.deleteObjectStore(name as 'hints');
          }
        }
      }

      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('days')) {
        const store = db.createObjectStore('days', { keyPath: 'id' });
        store.createIndex('by_sprint', 'sprint_id');
      }
      if (!db.objectStoreNames.contains('tasks')) {
        const store = db.createObjectStore('tasks', { keyPath: 'id' });
        store.createIndex('by_day', 'sprint_day_id');
      }
      if (!db.objectStoreNames.contains('submissions')) {
        const store = db.createObjectStore('submissions', { keyPath: 'client_uuid' });
        store.createIndex('by_task', 'task_id');
        store.createIndex('by_status', 'status');
      }
      if (!db.objectStoreNames.contains('ledger')) {
        db.createObjectStore('ledger', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('sessions')) {
        db.createObjectStore('sessions', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('rsvps')) {
        db.createObjectStore('rsvps', { keyPath: 'session_id' });
      }
      if (!db.objectStoreNames.contains('hints')) {
        db.createObjectStore('hints', { keyPath: 'task_id' });
      }
      if (!db.objectStoreNames.contains('unlocks')) {
        db.createObjectStore('unlocks', { keyPath: 'task_id' });
      }
      if (!db.objectStoreNames.contains('purchases')) {
        db.createObjectStore('purchases', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('portfolio')) {
        db.createObjectStore('portfolio', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('outbox')) {
        const store = db.createObjectStore('outbox', { keyPath: 'id' });
        store.createIndex('by_status', 'status');
        store.createIndex('by_group', 'groupKey');
      }
    },
    blocked() {
      console.warn('[design-os] IndexedDB upgrade blocked by another tab.');
    },
    terminated() {
      // Chrome can kill the connection under memory pressure; reopen lazily.
      dbPromise = null;
    },
  });

  return dbPromise;
}

/* -------------------------------------------------------------------------- */
/* Meta helpers                                                               */
/* -------------------------------------------------------------------------- */

export async function metaGet<T>(key: string): Promise<T | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const row = await db.get('meta', key);
  return row?.value as T | undefined;
}

export async function metaSet(key: string, value: unknown): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.put('meta', { key, value, updatedAt: Date.now() });
}

/** Wipes learner-scoped data on sign-out; keeps curriculum caches. */
export async function clearLearnerData(): Promise<void> {
  const db = await getDb();
  if (!db) return;
  const tx = db.transaction(
    ['submissions', 'ledger', 'rsvps', 'hints', 'unlocks', 'purchases', 'portfolio', 'outbox', 'meta'],
    'readwrite',
  );
  await Promise.all([
    tx.objectStore('submissions').clear(),
    tx.objectStore('ledger').clear(),
    tx.objectStore('rsvps').clear(),
    tx.objectStore('hints').clear(),
    tx.objectStore('unlocks').clear(),
    tx.objectStore('purchases').clear(),
    tx.objectStore('portfolio').clear(),
    tx.objectStore('outbox').clear(),
    tx.objectStore('meta').clear(),
    tx.done,
  ]);
}

/** Rough storage pressure read, surfaced in Settings. */
export async function estimateStorage(): Promise<{ usage: number; quota: number } | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.estimate) return null;
  const { usage = 0, quota = 0 } = await navigator.storage.estimate();
  return { usage, quota };
}

'use client';

import { getDb, metaGet } from '@/lib/offline/db';
import { uuid } from '@/lib/utils';
import type { CreditLedgerEntry, CreditReason } from '@/types/database';

/**
 * The credit ledger.
 *
 * Append-only. The balance is never stored as a number that can be edited — it
 * is the sum of every movement, and every movement carries an idempotency key.
 * That is what makes a retried purchase, a replayed subscription grant, or a
 * double-tapped unlock harmless: the second write is recognised and dropped.
 *
 * This module sits below both `repo.ts` and `billing.ts` so the two can share
 * the primitive without importing each other.
 */

export async function getLedger(): Promise<CreditLedgerEntry[]> {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.getAll('ledger');
  return rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export interface CreditsSummary {
  balance: number;
  /** Everything that ever entered the account: grants plus purchases. */
  lifetimeGranted: number;
  /** Everything spent unlocking challenges. */
  lifetimeSpent: number;
  recent: CreditLedgerEntry[];
}

export async function getCredits(): Promise<CreditsSummary> {
  const ledger = await getLedger();
  let granted = 0;
  let spent = 0;
  for (const entry of ledger) {
    if (entry.delta > 0) granted += entry.delta;
    else spent += -entry.delta;
  }
  return {
    balance: granted - spent,
    lifetimeGranted: granted,
    lifetimeSpent: spent,
    recent: ledger.slice(0, 12),
  };
}

export interface LedgerWrite {
  delta: number;
  reason: CreditReason;
  note: string | null;
  idempotencyKey: string;
  refType?: string | null;
  refId?: string | null;
}

/**
 * Appends one movement.
 *
 * Returns `applied: false` when the key has been seen before, so callers can
 * tell "already done" apart from "just done" without a second read.
 */
export async function appendLedger(
  write: LedgerWrite,
): Promise<{ applied: boolean; balance: number }> {
  const db = await getDb();
  if (!db) return { applied: false, balance: 0 };

  const existing = await db.getAll('ledger');
  const balance = existing.reduce((sum, entry) => sum + entry.delta, 0);

  if (existing.some((entry) => entry.idempotency_key === write.idempotencyKey)) {
    return { applied: false, balance };
  }

  await db.put('ledger', {
    id: uuid(),
    user_id: (await metaGet<string>('user.id')) ?? 'local',
    delta: write.delta,
    reason: write.reason,
    ref_type: write.refType ?? null,
    ref_id: write.refId ?? null,
    balance_after: balance + write.delta,
    note: write.note,
    idempotency_key: write.idempotencyKey,
    created_at: new Date().toISOString(),
  });

  return { applied: true, balance: balance + write.delta };
}

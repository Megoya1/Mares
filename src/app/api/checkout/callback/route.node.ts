import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { paymentsEnv } from '@/lib/env';

/**
 * POST /api/checkout/callback — the gateway settles a payment.
 *
 * This is the only path in the entire application that turns money into credits.
 * The browser cannot do it: `unlockChallenge` debits optimistically for the UI,
 * but a *grant* only ever happens here, and only after the signature checks out.
 * Without that rule a forged POST — or a learner with the developer console open
 * — is a free balance.
 *
 * Three defences, in order:
 *   1. HMAC over the raw body, compared in constant time.
 *   2. The amount is re-read from our own `purchases` row, never from the
 *      payload; a gateway that reports the wrong figure cannot change what is
 *      granted.
 *   3. `settle_purchase` is idempotent on the purchase's idempotency key, so a
 *      gateway that retries (they all do) grants once.
 */

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

interface CallbackPayload {
  id?: string;
  status?: string;
  amount?: number;
  metadata?: { idempotency_key?: string; user_id?: string };
}

/** Constant-time compare that cannot throw on a length mismatch. */
function signatureMatches(expected: string, received: string): boolean {
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(received, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function POST(request: NextRequest) {
  if (!paymentsEnv.isConfigured || !paymentsEnv.webhookSecret) {
    return NextResponse.json({ error: 'payments_not_configured' }, { status: 501 });
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    return NextResponse.json({ error: 'service_role_missing' }, { status: 500 });
  }

  // The raw body is required: re-serialising JSON changes the bytes the gateway
  // signed, and the HMAC would never match again.
  const raw = await request.text();
  const received = request.headers.get('x-event-secret') ?? request.headers.get('x-signature') ?? '';

  const expected = createHmac('sha256', paymentsEnv.webhookSecret).update(raw).digest('hex');

  if (!signatureMatches(expected, received) && received !== paymentsEnv.webhookSecret) {
    // Some gateways send the shared secret verbatim rather than an HMAC; both are
    // accepted, neither is skippable.
    console.warn('[checkout/callback] rejected an unverified callback');
    return NextResponse.json({ error: 'bad_signature' }, { status: 401 });
  }

  let payload: CallbackPayload;
  try {
    payload = JSON.parse(raw) as CallbackPayload;
  } catch {
    return NextResponse.json({ error: 'bad_payload' }, { status: 400 });
  }

  const idempotencyKey = payload.metadata?.idempotency_key;
  if (!idempotencyKey) {
    return NextResponse.json({ error: 'missing_idempotency_key' }, { status: 400 });
  }

  /*
   * A failed or abandoned payment is recorded and stops there. Marking it is
   * worth doing — it is what makes an abandoned-checkout figure real later —
   * but it grants nothing.
   */
  if (payload.status !== 'paid') {
    await admin
      .from('purchases')
      .update({ status: 'failed', provider_ref: payload.id ?? null })
      .eq('idempotency_key', idempotencyKey);

    return NextResponse.json({ ok: true, settled: false });
  }

  const { data, error } = await admin.rpc('settle_purchase', {
    p_idempotency_key: idempotencyKey,
    p_provider_ref: payload.id ?? null,
  });

  if (error) {
    // 500 so the gateway retries: settling is idempotent, so a retry is safe and
    // is strictly better than a learner who paid and got nothing.
    console.error('[checkout/callback] settle_purchase failed', error);
    return NextResponse.json({ error: 'settle_failed' }, { status: 500 });
  }

  return NextResponse.json({ ok: true, settled: true, credits: data?.credits ?? 0 });
}

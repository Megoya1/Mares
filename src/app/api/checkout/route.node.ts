import { NextResponse, type NextRequest } from 'next/server';
import { getSupabaseAdmin, getSupabaseAsUser } from '@/lib/supabase/admin';
import { paymentsEnv } from '@/lib/env';

/**
 * POST /api/checkout — starts a real payment.
 *
 * The browser is never trusted with an amount. It sends only *which* item it
 * wants; this route looks the price up in its own copy of the catalogue and
 * ignores anything else the client claims. That is the whole reason the endpoint
 * exists — a client-side price is a client-side discount.
 *
 * Credits are not granted here either. A `pending` purchase row is written, the
 * learner is redirected to the gateway's hosted page, and only the gateway's
 * server-to-server callback may settle it (`settle_purchase`, service role
 * only). A payment page the learner can close halfway must not be able to leave
 * them holding credits they did not pay for.
 *
 * With no gateway configured this returns 501 rather than pretending: the client
 * falls back to the demo provider, which says plainly that it takes no money.
 */

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

/* -------------------------------------------------------------------------- */
/* Server-side catalogue — the only prices that count                          */
/* -------------------------------------------------------------------------- */

const RIYAL = 100;

const PLAN_PRICES: Record<string, { amountMinor: number; credits: number; title: string }> = {
  monthly: { amountMinor: 199 * RIYAL, credits: 1400, title: 'الاشتراك الشهري' },
  annual: { amountMinor: 1990 * RIYAL, credits: 1400 + 2000, title: 'الاشتراك السنوي' },
};

const PACK_PRICES: Record<string, { amountMinor: number; credits: number; title: string }> = {
  starter: { amountMinor: 99 * RIYAL, credits: 400, title: 'حزمة البداية' },
  studio: { amountMinor: 199 * RIYAL, credits: 1000, title: 'حزمة الاستوديو' },
  agency: { amountMinor: 449 * RIYAL, credits: 2600, title: 'حزمة الوكالة' },
};

function bearer(request: NextRequest): string | null {
  const header = request.headers.get('authorization') ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match?.[1] ?? null;
}

interface CheckoutBody {
  kind?: 'subscription' | 'pack';
  item?: string;
  idempotency_key?: string;
}

/* -------------------------------------------------------------------------- */
/* Gateway                                                                    */
/* -------------------------------------------------------------------------- */

interface HostedInvoice {
  url: string;
  reference: string;
}

/**
 * Creates a hosted invoice with Moyasar, the default gateway for SAR.
 *
 * Deliberately the redirect flow rather than client-side tokenisation: no card
 * data touches this application, which keeps the PCI surface at zero. Swapping
 * gateways means replacing this one function — everything else is provider
 * agnostic.
 */
async function createHostedInvoice(input: {
  amountMinor: number;
  description: string;
  successUrl: string;
  backUrl: string;
  metadata: Record<string, string>;
}): Promise<HostedInvoice> {
  const response = await fetch('https://api.moyasar.com/v1/invoices', {
    method: 'POST',
    headers: {
      // Basic auth with the secret key as the username and an empty password.
      Authorization: `Basic ${Buffer.from(`${paymentsEnv.secretKey}:`).toString('base64')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: input.amountMinor,
      currency: 'SAR',
      description: input.description,
      success_url: input.successUrl,
      back_url: input.backUrl,
      metadata: input.metadata,
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`gateway rejected the invoice (${response.status}) ${detail.slice(0, 200)}`);
  }

  const invoice = (await response.json()) as { id?: string; url?: string };
  if (!invoice.url || !invoice.id) throw new Error('gateway returned no invoice url');

  return { url: invoice.url, reference: invoice.id };
}

/* -------------------------------------------------------------------------- */
/* Handler                                                                    */
/* -------------------------------------------------------------------------- */

export async function POST(request: NextRequest) {
  if (!paymentsEnv.isConfigured) {
    return NextResponse.json(
      {
        error: 'بوابة الدفع غير مربوطة على هذا الخادم.',
        reason: 'PAYMENT_SECRET_KEY is not configured',
      },
      { status: 501 },
    );
  }

  const token = bearer(request);
  const supabase = token ? getSupabaseAsUser(token) : null;
  const admin = getSupabaseAdmin();

  if (!supabase || !admin) {
    return NextResponse.json({ error: 'تحتاج تسجيل الدخول قبل الشراء.' }, { status: 401 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'تحتاج تسجيل الدخول قبل الشراء.' }, { status: 401 });
  }

  let body: CheckoutBody;
  try {
    body = (await request.json()) as CheckoutBody;
  } catch {
    return NextResponse.json({ error: 'طلب غير صالح.' }, { status: 400 });
  }

  const { kind, item, idempotency_key: idempotencyKey } = body;

  if (!kind || !item || !idempotencyKey) {
    return NextResponse.json({ error: 'طلب ناقص.' }, { status: 400 });
  }

  const priced = kind === 'subscription' ? PLAN_PRICES[item] : PACK_PRICES[item];
  if (!priced) {
    return NextResponse.json({ error: 'هذا العنصر غير موجود.' }, { status: 404 });
  }

  /*
   * Idempotency first. A learner who double-taps, or a mobile browser that
   * replays the request on resume, must land on the invoice already created
   * rather than being charged twice.
   */
  const { data: existing } = await admin
    .from('purchases')
    .select('id, status, provider_ref')
    .eq('idempotency_key', idempotencyKey)
    .maybeSingle();

  if (existing?.status === 'paid') {
    return NextResponse.json({ error: 'هذه العملية مكتملة بالفعل.' }, { status: 409 });
  }

  let invoice: HostedInvoice;
  try {
    invoice = await createHostedInvoice({
      amountMinor: priced.amountMinor,
      description: `Design OS — ${priced.title}`,
      successUrl: `${paymentsEnv.siteUrl}/wallet?checkout=success`,
      backUrl: `${paymentsEnv.siteUrl}/pricing?checkout=cancelled`,
      // Read back by the callback to decide what to settle.
      metadata: { user_id: user.id, kind, item, idempotency_key: idempotencyKey },
    });
  } catch (error) {
    console.error('[checkout] gateway failure', error);
    return NextResponse.json(
      { error: 'تعذّر إنشاء عملية الدفع. حاول مرة أخرى.' },
      { status: 502 },
    );
  }

  // Pending, always. Only the gateway callback may move this to `paid`, and only
  // `settle_purchase` may turn a paid row into credits.
  const { error: writeError } = await admin.from('purchases').upsert(
    {
      user_id: user.id,
      kind,
      item,
      credits: priced.credits,
      amount_minor: priced.amountMinor,
      currency: 'SAR',
      status: 'pending',
      provider: paymentsEnv.provider,
      provider_ref: invoice.reference,
      idempotency_key: idempotencyKey,
    },
    { onConflict: 'idempotency_key' },
  );

  if (writeError) {
    console.error('[checkout] could not record the pending purchase', writeError);
    return NextResponse.json({ error: 'تعذّر تسجيل العملية.' }, { status: 500 });
  }

  return NextResponse.json({ url: invoice.url, reference: invoice.reference });
}

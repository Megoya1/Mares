'use client';

import { getDb, metaGet, metaSet } from '@/lib/offline/db';
import { enqueue } from '@/lib/offline/outbox';
import { appendLedger, getCredits } from '@/lib/data/ledger';
import { TOTAL_CREDITS_BY_TRACK } from '@/lib/data/curriculum';
import { uuid } from '@/lib/utils';
import type {
  BillingInterval,
  ChallengeUnlock,
  CreditPack,
  CreditReason,
  Plan,
  PlanSlug,
  Purchase,
  Subscription,
} from '@/types/database';

/**
 * Monetisation.
 *
 * The model in one line: **credits are spent, never earned.**
 *
 * They enter the account two ways — a subscription that grants a fixed number
 * every billing month, or a pack bought outright — and they leave it exactly one
 * way: unlocking a challenge. Finishing a challenge pays nothing back. What it
 * pays is the pass: a score from the art director, a case study that can be
 * shown, a day marked done. Crediting work back into the balance would make the
 * sprint self-funding after the first purchase, which is the one thing a paid
 * platform cannot let happen.
 *
 * Two consequences worth stating, because they are easy to get wrong later:
 *
 *   1. The tutorial is included in the challenge price. It used to be a second
 *      charge; charging twice for one day's material is the kind of thing that
 *      makes a learner feel farmed. The lock that remains on it is pedagogical,
 *      not commercial — see `hint.reveal`.
 *
 *   2. Exactly one challenge is free per account, whichever the learner opens
 *      first, on top of the always-free 60-second taster. A starting *balance*
 *      would blur the paywall; one complete free challenge demonstrates the
 *      whole loop — brief, work, upload, critique — and then asks for money at
 *      the moment its value is obvious.
 *
 * Prices are integer halalas. No float ever touches an amount.
 */

/* -------------------------------------------------------------------------- */
/* Catalogue                                                                  */
/* -------------------------------------------------------------------------- */

/** One complete challenge, free, once per account. */
export const FIRST_CHALLENGE_FREE = true;

const RIYAL = 100;

/**
 * The monthly grant is sized against `TOTAL_CREDITS_BY_TRACK`: it clears a full
 * Foundations track with a little room, so "a track a month" is a promise the
 * plan can keep rather than a slogan. Heavier tracks cost more, which is the
 * honest way to price a harder sprint — and the annual bonus covers the gap.
 */
export const MONTHLY_CREDITS = 1400;

export const PLANS: Record<PlanSlug, Plan> = {
  free: {
    slug: 'free',
    title: 'التجربة',
    tagline: 'لتعرف إن كان هذا يناسبك — لا بطاقة، لا التزام.',
    price_minor: 0,
    currency: 'SAR',
    interval: null,
    monthly_credits: 0,
    activation_bonus: 0,
    features: [
      'مهمة الستين ثانية كاملة',
      'أول تحدٍّ مجاني بالكامل: البريف، الشرح، التسليم، ونقد المدير الفني',
      'دراسة حالة واحدة قابلة للمشاركة',
    ],
    is_default: true,
  },
  monthly: {
    slug: 'monthly',
    title: 'الاشتراك الشهري',
    tagline: 'مسار كامل كل شهر، مع نقد مباشر على كل تسليم.',
    price_minor: 199 * RIYAL,
    currency: 'SAR',
    interval: 'month',
    monthly_credits: MONTHLY_CREDITS,
    activation_bonus: 0,
    features: [
      `${MONTHLY_CREDITS} كريدت في بداية كل شهر`,
      'يكفي مسارًا كاملًا من أربعة عشر تحديًا',
      'نقد مكتوب من ماجد أحمد على كل تسليم',
      'جلسات النقد المباشر وإعاداتها',
      'الرصيد غير المستخدم يُرحّل — لا ينتهي في آخر الشهر',
    ],
    is_default: false,
  },
  annual: {
    slug: 'annual',
    title: 'الاشتراك السنوي',
    tagline: 'المسارات الثلاثة كلها، وشهران على حسابنا.',
    price_minor: 1990 * RIYAL,
    currency: 'SAR',
    interval: 'year',
    monthly_credits: MONTHLY_CREDITS,
    activation_bonus: 2000,
    features: [
      `${MONTHLY_CREDITS} كريدت شهريًا لمدة سنة`,
      '٢٠٠٠ كريدت مكافأة فورية عند التفعيل',
      'يغطي المسارات الثلاثة كاملة',
      'أولوية في ترتيب قائمة المراجعة',
      'شهران مجانًا مقابل الشهري',
    ],
    is_default: false,
  },
};

export const PLAN_ORDER: PlanSlug[] = ['free', 'monthly', 'annual'];

/**
 * Packs exist for the learner who does not want a subscription — someone
 * finishing one track, or topping up mid-month. They are deliberately worse
 * value per credit than subscribing, and the pricing page says so plainly
 * instead of hiding it in a comparison table.
 */
export const CREDIT_PACKS: CreditPack[] = [
  {
    slug: 'starter',
    title: 'حزمة البداية',
    credits: 400,
    price_minor: 99 * RIYAL,
    currency: 'SAR',
    best_value: false,
  },
  {
    slug: 'studio',
    title: 'حزمة الاستوديو',
    credits: 1000,
    price_minor: 199 * RIYAL,
    currency: 'SAR',
    best_value: true,
  },
  {
    slug: 'agency',
    title: 'حزمة الوكالة',
    credits: 2600,
    price_minor: 449 * RIYAL,
    currency: 'SAR',
    best_value: false,
  },
];

export function packFor(slug: string): CreditPack | null {
  return CREDIT_PACKS.find((pack) => pack.slug === slug) ?? null;
}

/** Cost of every track, so the pricing page can show what a plan actually buys. */
export const TRACK_COSTS = TOTAL_CREDITS_BY_TRACK;

/* -------------------------------------------------------------------------- */
/* Money formatting                                                           */
/* -------------------------------------------------------------------------- */

const riyals = new Intl.NumberFormat('ar-u-nu-latn', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/**
 * Splits an amount into digits and currency.
 *
 * They must stay separate in the markup: Latin digits inside an Arabic run are
 * reordered by the bidi algorithm the moment an Arabic letter sits next to them,
 * so "ر.س" belongs in its own element, never inside the `.num` span.
 */
export function formatPrice(minor: number): { amount: string; currency: string } {
  return { amount: riyals.format(minor / 100), currency: 'ر.س' };
}

/** Human labels for ledger rows, shared by the wallet and the settings screen. */
export const REASON_LABELS: Record<CreditReason, string> = {
  welcome_grant: 'رصيد ترحيبي',
  demo_grant: 'رصيد عرض',
  subscription_grant: 'رصيد الاشتراك الشهري',
  annual_bonus: 'مكافأة الاشتراك السنوي',
  pack_purchase: 'شراء حزمة كريدت',
  challenge_unlock: 'فتح تحدٍّ',
  refund: 'استرجاع',
  promo: 'رصيد ترويجي',
  manual_adjust: 'تعديل يدوي',
};

/** Riyals per hundred credits — the only fair way to compare a pack to a plan. */
export function pricePerHundred(minor: number, credits: number): string {
  if (credits <= 0) return '—';
  return riyals.format(Math.round((minor / 100 / credits) * 100 * 100) / 100);
}

/* -------------------------------------------------------------------------- */
/* Payment provider seam                                                      */
/* -------------------------------------------------------------------------- */

export interface CheckoutIntent {
  kind: 'subscription' | 'pack';
  /** Plan slug or pack slug. */
  item: string;
  title: string;
  credits: number;
  amountMinor: number;
  currency: 'SAR';
  idempotencyKey: string;
}

export interface CheckoutOutcome {
  ok: boolean;
  /** Gateway reference, stored on the purchase for reconciliation. */
  reference?: string;
  /** Set when the gateway needs the learner redirected to a hosted page. */
  redirectUrl?: string;
  error?: string;
}

export interface PaymentProvider {
  readonly id: string;
  readonly label: string;
  /** False for anything that does not move real money. */
  readonly isLive: boolean;
  checkout(intent: CheckoutIntent): Promise<CheckoutOutcome>;
}

/**
 * Settles instantly, locally, and takes no money.
 *
 * This is what runs until a merchant account is connected. It is a real
 * implementation of the interface rather than a stub — the whole purchase path,
 * ledger write, idempotency and receipt is exercised — and every surface that
 * uses it says "وضع تجريبي" so nobody mistakes it for a live till.
 */
const demoProvider: PaymentProvider = {
  id: 'demo',
  label: 'وضع تجريبي',
  isLive: false,
  async checkout(intent) {
    // A gateway round trip is not instant; keeping the delay means the pending
    // state on the button is a real state and not decoration.
    await new Promise((resolve) => setTimeout(resolve, 650));
    return { ok: true, reference: `demo_${intent.idempotencyKey.slice(0, 12)}` };
  },
};

/**
 * Hands off to the server, which is the only place allowed to talk to a gateway.
 *
 * A browser cannot be trusted with the amount, so `/api/checkout` re-derives it
 * from its own copy of the catalogue and ignores whatever the client claims. In
 * a static export that route does not exist, and the endpoint's absence surfaces
 * as a plain message rather than a silent failure.
 */
const hostedProvider: PaymentProvider = {
  id: 'hosted',
  label: 'بوابة الدفع',
  isLive: true,
  async checkout(intent) {
    try {
      const response = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: intent.kind,
          item: intent.item,
          idempotency_key: intent.idempotencyKey,
        }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        return { ok: false, error: body?.error ?? `تعذّر بدء الدفع (${response.status}).` };
      }

      const body = (await response.json()) as { url?: string; reference?: string };
      return { ok: true, redirectUrl: body.url, reference: body.reference };
    } catch {
      return { ok: false, error: 'تعذّر الوصول إلى بوابة الدفع. تحقّق من اتصالك ثم أعد المحاولة.' };
    }
  },
};

export function getPaymentProvider(): PaymentProvider {
  return process.env.NEXT_PUBLIC_PAYMENTS_LIVE === 'true' ? hostedProvider : demoProvider;
}

/* -------------------------------------------------------------------------- */
/* Subscription state                                                         */
/* -------------------------------------------------------------------------- */

const META_SUBSCRIPTION = 'billing.subscription';

export async function getSubscription(): Promise<Subscription | null> {
  return (await metaGet<Subscription>(META_SUBSCRIPTION)) ?? null;
}

async function putSubscription(subscription: Subscription | null): Promise<void> {
  await metaSet(META_SUBSCRIPTION, subscription);
  if (subscription) {
    await enqueue({
      kind: 'subscription.save',
      groupKey: 'subscription',
      payload: { ...subscription },
    });
  }
}

function addInterval(from: Date, interval: BillingInterval): Date {
  const next = new Date(from);
  if (interval === 'month') next.setMonth(next.getMonth() + 1);
  else next.setFullYear(next.getFullYear() + 1);
  return next;
}

/** `true` while the term still covers today and it has not been cancelled out. */
export function isSubscriptionActive(subscription: Subscription | null): boolean {
  if (!subscription) return false;
  if (subscription.status !== 'active' && subscription.status !== 'trialing') return false;
  return new Date(subscription.current_period_end).getTime() > Date.now();
}

export async function getActivePlan(): Promise<Plan> {
  const subscription = await getSubscription();
  return isSubscriptionActive(subscription) && subscription
    ? PLANS[subscription.plan]
    : PLANS.free;
}

/**
 * Which monthly grants this subscription owes but has not paid.
 *
 * Anchored to the day of month the term started, so the grant lands on the same
 * date every month. The returned keys are `YYYY-MM` period stamps, which become
 * the ledger idempotency keys — that is what makes granting twice impossible by
 * construction rather than by a flag someone can forget to set.
 */
function grantsDue(subscription: Subscription, now = new Date()): string[] {
  if (!isSubscriptionActive(subscription)) return [];

  const due: string[] = [];
  const termEnd = new Date(subscription.current_period_end);
  let cursor = new Date(subscription.current_period_start);
  const last = subscription.last_grant_on ? new Date(subscription.last_grant_on) : null;

  // Twelve is the ceiling for an annual term; the guard also stops a corrupted
  // date from spinning here forever.
  for (let i = 0; i < 12 && cursor <= now && cursor < termEnd; i += 1) {
    if (!last || cursor > last) due.push(cursor.toISOString().slice(0, 10));
    cursor = addInterval(cursor, 'month');
  }

  return due;
}

/**
 * Pays out every grant the subscription owes. Safe to call on every boot.
 */
export async function applyDueGrants(): Promise<number> {
  const subscription = await getSubscription();
  if (!subscription) return 0;

  const due = grantsDue(subscription);
  if (due.length === 0) return 0;

  let credited = 0;
  const plan = PLANS[subscription.plan];

  for (const stamp of due) {
    const result = await appendLedger({
      delta: plan.monthly_credits,
      reason: 'subscription_grant',
      note: `رصيد ${plan.title} · ${stamp.slice(0, 7)}`,
      idempotencyKey: `sub:${subscription.id}:${stamp.slice(0, 7)}`,
      refType: 'subscription',
      refId: subscription.id,
    });
    if (result.applied) credited += plan.monthly_credits;
  }

  await putSubscription({
    ...subscription,
    last_grant_on: due[due.length - 1] ?? subscription.last_grant_on,
    updated_at: new Date().toISOString(),
  });

  return credited;
}

/* -------------------------------------------------------------------------- */
/* Purchases                                                                  */
/* -------------------------------------------------------------------------- */

async function recordPurchase(purchase: Purchase): Promise<void> {
  const db = await getDb();
  if (db) await db.put('purchases', purchase);
  await enqueue({
    kind: 'purchase.record',
    groupKey: `purchase:${purchase.id}`,
    payload: { ...purchase },
  });
}

export async function getPurchases(): Promise<Purchase[]> {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.getAll('purchases');
  return rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export interface PurchaseOutcome {
  ok: boolean;
  error?: string;
  /** Set when a hosted gateway needs the learner sent somewhere. */
  redirectUrl?: string;
  creditsAdded?: number;
  balance?: number;
}

/**
 * Starts a subscription.
 *
 * The activation bonus and the first monthly grant are separate ledger entries
 * on purpose: a refund later needs to be able to claw back the bonus without
 * unwinding a month of legitimate usage.
 */
export async function subscribe(slug: PlanSlug): Promise<PurchaseOutcome> {
  const plan = PLANS[slug];
  if (!plan.interval) return { ok: false, error: 'هذه ليست خطة اشتراك.' };

  const provider = getPaymentProvider();
  const idempotencyKey = `sub:${slug}:${uuid()}`;

  const outcome = await provider.checkout({
    kind: 'subscription',
    item: slug,
    title: plan.title,
    credits: plan.monthly_credits,
    amountMinor: plan.price_minor,
    currency: 'SAR',
    idempotencyKey,
  });

  if (!outcome.ok) return { ok: false, error: outcome.error ?? 'لم تكتمل عملية الدفع.' };
  // A hosted gateway settles on its own callback; nothing is granted until then.
  if (outcome.redirectUrl) return { ok: true, redirectUrl: outcome.redirectUrl };

  const nowIso = new Date().toISOString();
  const start = new Date();
  const subscription: Subscription = {
    id: uuid(),
    user_id: (await metaGet<string>('user.id')) ?? 'local',
    plan: slug,
    status: 'active',
    interval: plan.interval,
    current_period_start: start.toISOString(),
    current_period_end: addInterval(start, plan.interval).toISOString(),
    cancel_at_period_end: false,
    last_grant_on: null,
    provider: provider.id,
    provider_ref: outcome.reference ?? null,
    created_at: nowIso,
    updated_at: nowIso,
  };

  await putSubscription(subscription);

  await recordPurchase({
    id: uuid(),
    user_id: subscription.user_id,
    kind: 'subscription',
    item: slug,
    credits: plan.monthly_credits + plan.activation_bonus,
    amount_minor: plan.price_minor,
    currency: 'SAR',
    status: 'paid',
    provider: provider.id,
    provider_ref: outcome.reference ?? null,
    idempotency_key: idempotencyKey,
    created_at: nowIso,
  });

  let creditsAdded = await applyDueGrants();

  if (plan.activation_bonus > 0) {
    const bonus = await appendLedger({
      delta: plan.activation_bonus,
      reason: 'annual_bonus',
      note: `مكافأة تفعيل ${plan.title}`,
      idempotencyKey: `bonus:${subscription.id}`,
      refType: 'subscription',
      refId: subscription.id,
    });
    if (bonus.applied) creditsAdded += plan.activation_bonus;
  }

  const credits = await getCredits();
  return { ok: true, creditsAdded, balance: credits.balance };
}

export async function buyPack(slug: string): Promise<PurchaseOutcome> {
  const pack = packFor(slug);
  if (!pack) return { ok: false, error: 'هذه الحزمة غير موجودة.' };

  const provider = getPaymentProvider();
  const idempotencyKey = `pack:${slug}:${uuid()}`;

  const outcome = await provider.checkout({
    kind: 'pack',
    item: slug,
    title: pack.title,
    credits: pack.credits,
    amountMinor: pack.price_minor,
    currency: 'SAR',
    idempotencyKey,
  });

  if (!outcome.ok) return { ok: false, error: outcome.error ?? 'لم تكتمل عملية الدفع.' };
  if (outcome.redirectUrl) return { ok: true, redirectUrl: outcome.redirectUrl };

  const nowIso = new Date().toISOString();
  const purchaseId = uuid();

  await recordPurchase({
    id: purchaseId,
    user_id: (await metaGet<string>('user.id')) ?? 'local',
    kind: 'pack',
    item: slug,
    credits: pack.credits,
    amount_minor: pack.price_minor,
    currency: 'SAR',
    status: 'paid',
    provider: provider.id,
    provider_ref: outcome.reference ?? null,
    idempotency_key: idempotencyKey,
    created_at: nowIso,
  });

  const result = await appendLedger({
    delta: pack.credits,
    reason: 'pack_purchase',
    note: pack.title,
    idempotencyKey: `purchase:${purchaseId}`,
    refType: 'purchase',
    refId: purchaseId,
  });

  return { ok: true, creditsAdded: result.applied ? pack.credits : 0, balance: result.balance };
}

/**
 * Cancels at the end of the paid term rather than immediately.
 *
 * Someone who paid for a month keeps the month. Cutting access on the day of
 * cancellation would be taking money for time not given.
 */
export async function cancelSubscription(): Promise<{ ok: boolean; endsOn?: string }> {
  const subscription = await getSubscription();
  if (!subscription) return { ok: false };
  await putSubscription({
    ...subscription,
    cancel_at_period_end: true,
    updated_at: new Date().toISOString(),
  });
  return { ok: true, endsOn: subscription.current_period_end };
}

export async function resumeSubscription(): Promise<{ ok: boolean }> {
  const subscription = await getSubscription();
  if (!subscription) return { ok: false };
  await putSubscription({
    ...subscription,
    cancel_at_period_end: false,
    updated_at: new Date().toISOString(),
  });
  return { ok: true };
}

/* -------------------------------------------------------------------------- */
/* Unlocks                                                                    */
/* -------------------------------------------------------------------------- */

export async function getUnlocks(): Promise<Map<string, ChallengeUnlock>> {
  const db = await getDb();
  if (!db) return new Map();
  const rows = await db.getAll('unlocks');
  return new Map(rows.map((row) => [row.task_id, row]));
}

/** Has the one free challenge been spent? */
export async function freeUnlockUsed(): Promise<boolean> {
  const unlocks = await getUnlocks();
  return [...unlocks.values()].some((unlock) => unlock.was_free);
}

export type UnlockRefusal = 'insufficient_credits' | 'not_found';

export interface UnlockOutcome {
  ok: boolean;
  reason?: UnlockRefusal;
  /** How short the learner is, so the paywall can say it exactly. */
  shortBy?: number;
  wasFree?: boolean;
  balance?: number;
}

export interface UnlockableChallenge {
  taskId: string;
  title: string;
  creditCost: number;
}

/**
 * Buys access to one challenge.
 *
 * Idempotent on `task_id`: re-unlocking something already owned is a no-op, not
 * a second charge. The free allowance is consumed here rather than checked in
 * the UI, so there is exactly one place that can give it away.
 */
export async function unlockChallenge(challenge: UnlockableChallenge): Promise<UnlockOutcome> {
  const db = await getDb();
  const unlocks = await getUnlocks();
  const credits = await getCredits();

  if (unlocks.has(challenge.taskId)) return { ok: true, balance: credits.balance };

  // Free by price (the taster), or free by allowance (the first one opened).
  const freeByPrice = challenge.creditCost <= 0;
  const freeByAllowance = FIRST_CHALLENGE_FREE && !(await freeUnlockUsed());
  const isFree = freeByPrice || freeByAllowance;

  if (!isFree && credits.balance < challenge.creditCost) {
    return {
      ok: false,
      reason: 'insufficient_credits',
      shortBy: challenge.creditCost - credits.balance,
      balance: credits.balance,
    };
  }

  const unlock: ChallengeUnlock = {
    user_id: (await metaGet<string>('user.id')) ?? 'local',
    task_id: challenge.taskId,
    credits_paid: isFree ? 0 : challenge.creditCost,
    // Only the allowance marks the record; a zero-priced taster must not burn it.
    was_free: !freeByPrice && freeByAllowance,
    unlocked_at: new Date().toISOString(),
  };

  if (db) await db.put('unlocks', unlock);

  let balance = credits.balance;
  if (!isFree) {
    const result = await appendLedger({
      delta: -challenge.creditCost,
      reason: 'challenge_unlock',
      note: challenge.title,
      idempotencyKey: `unlock:${challenge.taskId}`,
      refType: 'task',
      refId: challenge.taskId,
    });
    balance = result.balance;
  }

  await enqueue({
    kind: 'challenge.unlock',
    groupKey: `unlock:${challenge.taskId}`,
    payload: { task_id: challenge.taskId, was_free: unlock.was_free },
  });

  return { ok: true, wasFree: unlock.was_free, balance };
}

/* -------------------------------------------------------------------------- */
/* Aggregate view                                                             */
/* -------------------------------------------------------------------------- */

export interface BillingState {
  plan: Plan;
  subscription: Subscription | null;
  active: boolean;
  balance: number;
  lifetimeGranted: number;
  lifetimeSpent: number;
  unlockedCount: number;
  freeUnlockAvailable: boolean;
  provider: { id: string; label: string; isLive: boolean };
}

export async function getBillingState(): Promise<BillingState> {
  const [subscription, credits, unlocks] = await Promise.all([
    getSubscription(),
    getCredits(),
    getUnlocks(),
  ]);
  const provider = getPaymentProvider();
  const active = isSubscriptionActive(subscription);

  return {
    plan: active && subscription ? PLANS[subscription.plan] : PLANS.free,
    subscription,
    active,
    balance: credits.balance,
    lifetimeGranted: credits.lifetimeGranted,
    lifetimeSpent: credits.lifetimeSpent,
    unlockedCount: unlocks.size,
    freeUnlockAvailable:
      FIRST_CHALLENGE_FREE &&
      ![...unlocks.values()].some((unlock) => unlock.was_free),
    provider: { id: provider.id, label: provider.label, isLive: provider.isLive },
  };
}

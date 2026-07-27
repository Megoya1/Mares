import { TOTAL_CREDITS_BY_TRACK } from '@/lib/data/curriculum';
import type { CreditPack, CreditReason, Plan, PlanSlug } from '@/types/database';

/**
 * The price list.
 *
 * Deliberately free of `'use client'` and of any browser API, because the
 * landing page renders on the server and has to be able to print a price. A
 * server component importing a client module gets a reference proxy, not the
 * data — the plan comes back `undefined` and the build fails at page-collection
 * time, which is exactly how this file came to exist.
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

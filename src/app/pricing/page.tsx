'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Badge } from '@/components/ui/badge';
import { Button, ButtonLink } from '@/components/ui/button';
import { ThemeToggle } from '@/components/theme';
import { ArrowNext, Check, Coin, Logo, Sparkle, Video, X } from '@/components/ui/icons';
import { useToast } from '@/components/ui/toast';
import { useRepo } from '@/hooks/use-repo';
import {
  CREDIT_PACKS,
  MONTHLY_CREDITS,
  PLANS,
  PLAN_ORDER,
  buyPack,
  formatPrice,
  getBillingState,
  pricePerHundred,
  subscribe,
} from '@/lib/data/billing';
import { TRACKS, TRACK_ORDER, TOTAL_CREDITS_BY_TRACK } from '@/lib/data/curriculum';
import { ART_DIRECTOR } from '@/lib/data/curriculum';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { PlanSlug } from '@/types/database';

/**
 * Pricing.
 *
 * Written to be understood in one pass, because the model is unusual enough that
 * a vague page would read as a trick: credits are the currency, challenges cost
 * them, and finishing a challenge pays nothing back. Everything on this screen
 * exists to make that arithmetic checkable — the cost of every track is printed,
 * the monthly grant is printed, and the packs say outright that they are worse
 * value than subscribing.
 */

function Price({ minor, interval }: { minor: number; interval: string | null }) {
  const { amount, currency } = formatPrice(minor);
  return (
    <p className="flex items-baseline gap-1.5">
      <span className="num text-[2.25rem] leading-none font-semibold">{amount}</span>
      <span className="text-[13px] text-muted">{currency}</span>
      {interval ? <span className="text-[12.5px] text-subtle">/ {interval}</span> : null}
    </p>
  );
}

export default function PricingPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { data: billing, reload } = useRepo(() => getBillingState(), []);
  const [busy, setBusy] = useState<string | null>(null);

  const activePlan = billing?.active ? billing.subscription?.plan : 'free';

  const startPlan = async (slug: PlanSlug) => {
    setBusy(slug);
    const result = await subscribe(slug);
    setBusy(null);

    if (!result.ok) {
      toast({ tone: 'error', title: 'تعذّر إتمام الاشتراك', body: result.error });
      return;
    }
    if (result.redirectUrl) {
      // `assign` rather than an href write: a hosted gateway owns the next page.
      window.location.assign(result.redirectUrl);
      return;
    }

    reload();
    toast({
      tone: 'credit',
      title: `فُعّل ${PLANS[slug].title}`,
      body: `أُضيف ${formatNumber(result.creditsAdded ?? 0)} كريدت إلى رصيدك.`,
    });
    router.push('/wallet');
  };

  const purchase = async (slug: string) => {
    setBusy(slug);
    const result = await buyPack(slug);
    setBusy(null);

    if (!result.ok) {
      toast({ tone: 'error', title: 'تعذّر إتمام الشراء', body: result.error });
      return;
    }
    if (result.redirectUrl) {
      // `assign` rather than an href write: a hosted gateway owns the next page.
      window.location.assign(result.redirectUrl);
      return;
    }

    reload();
    toast({
      tone: 'credit',
      title: 'أُضيف الرصيد',
      body: `${formatNumber(result.creditsAdded ?? 0)} كريدت. رصيدك ${formatNumber(result.balance ?? 0)}.`,
    });
  };

  return (
    <div className="min-h-dvh">
      {/* --------------------------------------------------------------- nav */}
      <header className="glass-flat sticky top-0 z-40 border-b border-[var(--hairline)]">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-5">
          <Link href="/" className="flex items-center gap-2.5">
            <Logo className="size-8 rounded-[9px]" />
            <span className="text-[15px] font-semibold">Design OS</span>
          </Link>
          <div className="ms-auto flex items-center gap-2">
            <ThemeToggle />
            <ButtonLink href="/dashboard" size="sm" variant="secondary">
              الاستوديو
            </ButtonLink>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-14">
        {/* ------------------------------------------------------------ intro */}
        <motion.header
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        >
          <p className="overline">الأسعار</p>
          <h1 className="display-1 mt-3">تدفع مقابل التحدي. والاجتياز لك.</h1>
          <p className="measure mt-4 text-[15px] leading-[1.85] text-muted">
            الكريدت عملة إنفاق لا مكافأة: تحصل عليه باشتراك أو بحزمة، وتصرفه لفتح تحدٍّ. إنهاء
            التحدي لا يعيد لك كريدت — يعيد لك تقييمًا من {ART_DIRECTOR.name} ونقدًا مكتوبًا وعملًا
            يصلح لملفك. أول تحدٍّ مجاني بالكامل، مرة واحدة، أيّ تحدٍّ تختاره.
          </p>
        </motion.header>

        {/* ------------------------------------------------- how credits work */}
        <section className="mt-12 grid gap-x-6 gap-y-6 sm:grid-cols-3">
          {[
            {
              n: '01',
              title: 'تحصل على كريدت',
              body: `باشتراك شهري أو سنوي يمنحك ${formatNumber(MONTHLY_CREDITS)} كريدت كل شهر، أو بحزمة تشتريها مرة واحدة.`,
            },
            {
              n: '02',
              title: 'تفتح تحديًا',
              body: 'كل تحدٍّ له سعر بحسب ثقله: من ٥٠ إلى ١٧٠ كريدت. السعر يشمل البريف وفيديو الشرح والتدقيق الآلي والنقد.',
            },
            {
              n: '03',
              title: 'تكسب الاجتياز',
              body: 'تقييم من ١٠٠، نقد مكتوب باسم المدير الفني، يوم مُعتمد في سجلك، ودراسة حالة تُعرض. لا كريدت.',
            },
          ].map((step) => (
            <div key={step.n} className="hairline-t relative overflow-hidden pt-5">
              <span aria-hidden className="numeral-xl pointer-events-none absolute -top-2 end-0">
                {step.n}
              </span>
              <p className="title relative">{step.title}</p>
              <p className="measure-tight relative mt-2 text-[13px] leading-[1.8] text-muted">
                {step.body}
              </p>
            </div>
          ))}
        </section>

        {/* ------------------------------------------------------------ plans */}
        <section className="mt-16">
          <h2 className="display-3">الاشتراك</h2>
          <p className="measure mt-2.5 text-[13.5px] leading-[1.8] text-muted">
            الرصيد الشهري مقدّر ليغطي مسارًا كاملًا في الشهر. ما لا تستخدمه يُرحّل — لا ينتهي في آخر
            الشهر.
          </p>

          <div className="mt-6 grid gap-4 lg:grid-cols-3">
            {PLAN_ORDER.map((slug) => {
              const plan = PLANS[slug];
              const isCurrent = activePlan === slug;
              const featured = slug === 'monthly';

              return (
                <div
                  key={slug}
                  className={cn(
                    'relative flex flex-col rounded-2xl p-6',
                    featured
                      ? 'bg-accent-wash ring-1 ring-inset ring-accent/32'
                      : 'bg-raised hairline',
                  )}
                >
                  {featured ? (
                    <span className="absolute -top-2.5 start-6">
                      <Badge tone="accent">الأكثر اختيارًا</Badge>
                    </span>
                  ) : null}

                  <div className="flex items-start justify-between gap-3">
                    <p className={cn('title', featured && 'text-accent-ink')}>{plan.title}</p>
                    {isCurrent ? <Badge tone="success">خطتك</Badge> : null}
                  </div>

                  <div className="mt-4">
                    <Price
                      minor={plan.price_minor}
                      interval={plan.interval === 'month' ? 'شهريًا' : plan.interval === 'year' ? 'سنويًا' : null}
                    />
                  </div>

                  <p className="measure-tight mt-3 text-[12.5px] leading-[1.75] text-muted">
                    {plan.tagline}
                  </p>

                  <ul className="mt-5 flex-1 space-y-2.5">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2.5">
                        <span
                          className={cn(
                            'mt-0.5 grid size-4 shrink-0 place-items-center rounded-full',
                            featured ? 'bg-accent text-accent-on' : 'bg-success-500/16 text-success-400',
                          )}
                        >
                          <Check className="size-2.5" />
                        </span>
                        <span className="text-[12.5px] leading-[1.7] text-muted">{feature}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-6">
                    {slug === 'free' ? (
                      <ButtonLink href="/onboarding" variant="secondary" block size="md">
                        ابدأ مجانًا
                      </ButtonLink>
                    ) : isCurrent ? (
                      <ButtonLink href="/wallet" variant="secondary" block size="md">
                        إدارة الاشتراك
                      </ButtonLink>
                    ) : (
                      <Button
                        variant={featured ? 'accent' : 'primary'}
                        block
                        size="md"
                        loading={busy === slug}
                        disabled={busy !== null}
                        onClick={() => void startPlan(slug)}
                      >
                        اشترك الآن
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* ------------------------------------------------------------ packs */}
        <section className="mt-16">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="display-3">حزم الكريدت</h2>
              <p className="measure mt-2.5 text-[13.5px] leading-[1.8] text-muted">
                بلا اشتراك وبلا تجديد. مناسبة إن أردت إنهاء مسار واحد فقط، أو زيادة رصيدك في منتصف
                الشهر. سعر الكريدت فيها أعلى من الاشتراك — والفرق مكتوب أمامك.
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {CREDIT_PACKS.map((pack) => {
              const { amount, currency } = formatPrice(pack.price_minor);
              return (
                <div
                  key={pack.slug}
                  className={cn(
                    'flex flex-col rounded-2xl p-5',
                    pack.best_value ? 'bg-credit-500/8 ring-1 ring-inset ring-credit-500/25' : 'bg-raised hairline',
                  )}
                >
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[13.5px] font-semibold">{pack.title}</p>
                    {pack.best_value ? <Badge tone="credit">أفضل قيمة</Badge> : null}
                  </div>

                  <p className="mt-3 flex items-center gap-2 text-credit-400">
                    <Coin className="size-[18px]" />
                    <span className="num text-[1.6rem] leading-none font-semibold">
                      {formatNumber(pack.credits)}
                    </span>
                    <span className="text-[12.5px]">كريدت</span>
                  </p>

                  <p className="mt-3 flex items-baseline gap-1.5">
                    <span className="num text-[1.15rem] font-semibold">{amount}</span>
                    <span className="text-[12px] text-muted">{currency}</span>
                  </p>

                  <p className="mt-1.5 text-[11px] text-subtle">
                    <span className="num">{pricePerHundred(pack.price_minor, pack.credits)}</span>{' '}
                    ر.س لكل ١٠٠ كريدت
                  </p>

                  <Button
                    className="mt-5"
                    variant={pack.best_value ? 'credit' : 'secondary'}
                    size="md"
                    block
                    loading={busy === pack.slug}
                    disabled={busy !== null}
                    onClick={() => void purchase(pack.slug)}
                  >
                    اشترِ الحزمة
                  </Button>
                </div>
              );
            })}
          </div>

          <p className="mt-4 flex items-start gap-2 text-[12px] leading-[1.7] text-subtle">
            <Sparkle className="mt-0.5 size-3.5 shrink-0 text-accent-ink" />
            للمقارنة: الاشتراك الشهري يعطيك{' '}
            <span className="num">{formatNumber(MONTHLY_CREDITS)}</span> كريدت بـ{' '}
            <span className="num">{pricePerHundred(PLANS.monthly.price_minor, MONTHLY_CREDITS)}</span>{' '}
            ر.س لكل ١٠٠ — أقل من أي حزمة.
          </p>
        </section>

        {/* ---------------------------------------------------- what it costs */}
        <section className="mt-16">
          <h2 className="display-3">تكلفة كل مسار</h2>
          <p className="measure mt-2.5 text-[13.5px] leading-[1.8] text-muted">
            أربعة عشر تحديًا في كل مسار. هذه تكلفتها كاملة إن فتحتها يومًا بيوم — بلا أرقام مخفية.
          </p>

          <ul className="mt-6 divide-y divide-[var(--hairline)]">
            {TRACK_ORDER.map((slug) => {
              const meta = TRACKS[slug];
              const cost = TOTAL_CREDITS_BY_TRACK[slug];
              const months = cost / MONTHLY_CREDITS;
              return (
                <li key={slug} className="flex flex-wrap items-center gap-4 py-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-[13.5px] font-medium">{meta.title}</p>
                    <p className="mt-1 text-[11.5px] text-subtle">{meta.subtitle}</p>
                  </div>
                  <span className="text-[11.5px] text-subtle">
                    ≈ <span className="num">{months.toFixed(1)}</span> شهر اشتراك
                  </span>
                  <span className="flex items-center gap-1.5 text-[13px] font-semibold text-credit-400">
                    <Coin className="size-4" />
                    <span className="num">{formatNumber(cost)}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        {/* --------------------------------------------------- what it is not */}
        <section className="mt-16 rounded-2xl bg-sunken p-6">
          <h2 className="title">ما لا تدفع مقابله</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {[
              { icon: <Video className="size-3.5" />, label: 'فيديو الشرح — مشمول في سعر التحدي، لا يُحاسب عليه مرتين' },
              { icon: <Check className="size-3.5" />, label: 'نقد المدير الفني والتقييم — داخل السعر' },
              { icon: <Check className="size-3.5" />, label: 'جلسات النقد المباشر وإعاداتها — للمشتركين' },
              { icon: <Check className="size-3.5" />, label: 'دراسة الحالة والرابط العام — بلا رسوم' },
            ].map((item) => (
              <li key={item.label} className="flex items-start gap-2.5">
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-md bg-success-500/14 text-success-400">
                  {item.icon}
                </span>
                <span className="text-[12.5px] leading-[1.7] text-muted">{item.label}</span>
              </li>
            ))}
          </ul>

          <div className="hairline-t mt-5 flex items-start gap-2.5 pt-4">
            <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-md bg-danger-500/12 text-danger-400">
              <X className="size-3" />
            </span>
            <p className="text-[12.5px] leading-[1.7] text-muted">
              ولا يوجد كريدت مقابل إنهاء المهام. لو كان موجودًا لأصبح المسار يمول نفسه بعد أول
              شراء — وهذا يعني منصة تتوقف عن العمل. المكسب معنوي وعملي: اجتياز موثّق وعمل تعرضه.
            </p>
          </div>
        </section>

        {/* ------------------------------------------------------------- demo */}
        {billing && !billing.provider.isLive ? (
          <p className="mt-8 rounded-xl bg-warn-500/8 px-4 py-3.5 text-[12px] leading-[1.7] text-warn-400 ring-1 ring-inset ring-warn-500/22">
            بوابة الدفع غير موصولة في هذه البيئة: الاشتراك والشراء يعملان بوضع تجريبي، يضيفان الرصيد
            محليًا ولا يسحبان أي مبلغ. اربط البوابة عبر{' '}
            <span className="num" dir="ltr">
              NEXT_PUBLIC_PAYMENTS_LIVE
            </span>{' '}
            ومفاتيح المزوّد لتفعيل الدفع الحقيقي.
          </p>
        ) : null}

        <div className="mt-10 flex flex-wrap items-center gap-3">
          <ButtonLink href="/onboarding" size="lg" trailing={<ArrowNext className="size-4" />}>
            جرّب مهمة الستين ثانية
          </ButtonLink>
          <ButtonLink href="/wallet" size="lg" variant="secondary">
            محفظتي
          </ButtonLink>
        </div>
      </main>
    </div>
  );
}

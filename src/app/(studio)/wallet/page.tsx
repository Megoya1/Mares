'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Badge, CreditChip } from '@/components/ui/badge';
import { Button, ButtonLink } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/card';
import { Modal } from '@/components/ui/modal';
import { SkeletonCard } from '@/components/ui/skeleton';
import { Alert, ArrowNext, Check, Coin, Layers, Sparkle } from '@/components/ui/icons';
import { useToast } from '@/components/ui/toast';
import { useRepo } from '@/hooks/use-repo';
import {
  CREDIT_PACKS,
  MONTHLY_CREDITS,
  REASON_LABELS,
  buyPack,
  cancelSubscription,
  formatPrice,
  getBillingState,
  getPurchases,
  resumeSubscription,
} from '@/lib/data/billing';
import { getLedger } from '@/lib/data/repo';
import { formatDateMedium, formatNumber, formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * The wallet.
 *
 * Every credit that ever entered or left the account, with a reason attached.
 * A paid product that shows a balance without showing how it got there invites
 * exactly one question, and the support thread that follows costs more than the
 * screen did.
 */
export default function WalletPage() {
  const { toast } = useToast();
  const { data: billing, loading, reload } = useRepo(() => getBillingState(), []);
  const { data: ledger } = useRepo(() => getLedger(), []);
  const { data: purchases } = useRepo(() => getPurchases(), []);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const topUp = async (slug: string) => {
    setBusy(slug);
    const result = await buyPack(slug);
    setBusy(null);

    if (!result.ok) {
      toast({ tone: 'error', title: 'تعذّر الشراء', body: result.error });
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
      body: `${formatNumber(result.creditsAdded ?? 0)} كريدت.`,
    });
  };

  const cancel = async () => {
    const result = await cancelSubscription();
    setConfirmCancel(false);
    reload();
    if (result.ok) {
      toast({
        tone: 'info',
        title: 'أُلغي التجديد',
        body: `يبقى اشتراكك عاملًا حتى ${formatDateMedium(result.endsOn ?? new Date())}.`,
      });
    }
  };

  const resume = async () => {
    await resumeSubscription();
    reload();
    toast({ tone: 'success', title: 'أُعيد التجديد', body: 'سيتجدد اشتراكك في نهاية المدة.' });
  };

  if (loading || !billing) {
    return (
      <div className="space-y-4">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  const { subscription, plan, active } = billing;

  return (
    <div className="space-y-9">
      {/* ------------------------------------------------------------- header */}
      <header>
        <p className="overline">المحفظة</p>
        <h1 className="display-2 mt-2">رصيدك وحركاته</h1>
        <p className="measure mt-3 text-[14.5px] leading-[1.85] text-muted">
          الكريدت يُصرف لفتح التحديات. لا شيء يعيده إلى رصيدك إلا اشتراك أو شراء — إنهاء التحديات
          يمنحك الاجتياز، لا الرصيد.
        </p>
      </header>

      {/* ------------------------------------------------------------ balance */}
      <section className="grid gap-x-6 gap-y-5 sm:grid-cols-3">
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="hairline-t pt-4"
        >
          <p className="overline">الرصيد الحالي</p>
          <p className="mt-1.5 flex items-center gap-2 text-credit-400">
            <Coin className="size-6" />
            <span className="num text-[2.5rem] leading-none font-semibold">
              {formatNumber(billing.balance)}
            </span>
          </p>
          <p className="mt-2 text-[11.5px] text-subtle">
            يكفي لفتح ما بين{' '}
            <span className="num">{Math.floor(billing.balance / 170)}</span> و{' '}
            <span className="num">{Math.floor(billing.balance / 50)}</span> تحديًا
          </p>
        </motion.div>

        <div className="hairline-t pt-4">
          <p className="overline">إجمالي ما دخل</p>
          <p className="num mt-1.5 text-2xl font-semibold">{formatNumber(billing.lifetimeGranted)}</p>
          <p className="mt-2 text-[11.5px] text-subtle">من الاشتراكات والحزم</p>
        </div>

        <div className="hairline-t pt-4">
          <p className="overline">إجمالي ما صُرف</p>
          <p className="num mt-1.5 text-2xl font-semibold">{formatNumber(billing.lifetimeSpent)}</p>
          <p className="mt-2 text-[11.5px] text-subtle">
            على <span className="num">{billing.unlockedCount}</span> تحديًا مفتوحًا
          </p>
        </div>
      </section>

      {billing.freeUnlockAvailable ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-accent-wash px-4 py-3.5 ring-1 ring-inset ring-accent/25">
          <p className="flex items-center gap-2.5 text-[12.5px] text-accent-ink">
            <Sparkle className="size-4 shrink-0" />
            تحديك الأول المجاني لم يُستخدم بعد — أي تحدٍّ تختاره، بلا مقابل.
          </p>
          <ButtonLink href="/dashboard" size="sm" variant="accent">
            اختر تحديًا
          </ButtonLink>
        </div>
      ) : null}

      {!billing.provider.isLive ? (
        <p className="flex items-start gap-2.5 rounded-xl bg-warn-500/8 px-4 py-3.5 text-[12px] leading-[1.7] text-warn-400 ring-1 ring-inset ring-warn-500/22">
          <Alert className="mt-0.5 size-4 shrink-0" />
          بوابة الدفع غير موصولة: كل شراء هنا تجريبي ولا يسحب مبلغًا. الرصيد المضاف محلي على هذا
          الجهاز.
        </p>
      ) : null}

      {/* ------------------------------------------------------- subscription */}
      <section>
        <h2 className="display-3">اشتراكك</h2>

        {active && subscription ? (
          <div className="mt-5 rounded-2xl bg-raised p-5 hairline">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <p className="title">{plan.title}</p>
                  <Badge tone={subscription.cancel_at_period_end ? 'warn' : 'success'}>
                    {subscription.cancel_at_period_end ? 'ينتهي ولا يتجدد' : 'نشط'}
                  </Badge>
                </div>
                <p className="mt-2 text-[12.5px] text-muted">
                  <span className="num">{formatNumber(plan.monthly_credits)}</span> كريدت في بداية كل
                  شهر · يتجدد {formatRelative(subscription.current_period_end)}
                </p>
                {subscription.last_grant_on ? (
                  <p className="mt-1 text-[11.5px] text-subtle">
                    آخر رصيد شهري: {formatDateMedium(subscription.last_grant_on)}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {subscription.cancel_at_period_end ? (
                  <Button size="sm" variant="secondary" onClick={() => void resume()}>
                    أعِد التجديد
                  </Button>
                ) : (
                  <Button size="sm" variant="ghost" onClick={() => setConfirmCancel(true)}>
                    ألغِ التجديد
                  </Button>
                )}
                <ButtonLink href="/pricing" size="sm" variant="secondary">
                  تغيير الخطة
                </ButtonLink>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-raised p-5 hairline">
            <div className="min-w-0">
              <p className="title">لا اشتراك</p>
              <p className="measure-tight mt-1.5 text-[12.5px] leading-[1.75] text-muted">
                الاشتراك الشهري يمنحك <span className="num">{formatNumber(MONTHLY_CREDITS)}</span>{' '}
                كريدت شهريًا — يكفي مسارًا كاملًا، وأرخص من الحزم لكل كريدت.
              </p>
            </div>
            <ButtonLink href="/pricing" size="md" trailing={<ArrowNext className="size-4" />}>
              اطّلع على الخطط
            </ButtonLink>
          </div>
        )}
      </section>

      {/* -------------------------------------------------------------- packs */}
      <section>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="display-3">زيادة الرصيد</h2>
          <ButtonLink href="/pricing" variant="ghost" size="sm">
            كل الخطط والحزم
          </ButtonLink>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {CREDIT_PACKS.map((pack) => {
            const { amount, currency } = formatPrice(pack.price_minor);
            return (
              <div
                key={pack.slug}
                className={cn(
                  'rounded-2xl p-4',
                  pack.best_value
                    ? 'bg-credit-500/8 ring-1 ring-inset ring-credit-500/25'
                    : 'bg-raised hairline',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] font-medium">{pack.title}</p>
                  {pack.best_value ? <Badge tone="credit">أفضل قيمة</Badge> : null}
                </div>
                <p className="mt-2.5 flex items-baseline gap-1.5">
                  <span className="num text-xl font-semibold text-credit-400">
                    {formatNumber(pack.credits)}
                  </span>
                  <span className="text-[11.5px] text-muted">كريدت</span>
                </p>
                <p className="mt-1 flex items-baseline gap-1 text-[12px] text-subtle">
                  <span className="num">{amount}</span>
                  <span>{currency}</span>
                </p>
                <Button
                  className="mt-3.5"
                  size="sm"
                  block
                  variant={pack.best_value ? 'credit' : 'secondary'}
                  loading={busy === pack.slug}
                  disabled={busy !== null}
                  onClick={() => void topUp(pack.slug)}
                >
                  اشترِ
                </Button>
              </div>
            );
          })}
        </div>
      </section>

      {/* ------------------------------------------------------------- ledger */}
      <section>
        <h2 className="display-3">كل الحركات</h2>

        {!ledger || ledger.length === 0 ? (
          <div className="mt-5">
            <EmptyState
              icon={<Coin className="size-6" />}
              title="لا حركات بعد"
              body="أول حركة ستكون اشتراكك أو حزمتك الأولى."
            />
          </div>
        ) : (
          <ul className="mt-5 divide-y divide-[var(--hairline)]">
            {ledger.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-center gap-4 py-3.5">
                <span
                  className={cn(
                    'grid size-9 shrink-0 place-items-center rounded-xl',
                    entry.delta > 0
                      ? 'bg-success-500/12 text-success-400'
                      : 'bg-raised text-muted',
                  )}
                >
                  {entry.delta > 0 ? <Check className="size-4" /> : <Layers className="size-4" />}
                </span>

                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium">
                    {entry.note ?? REASON_LABELS[entry.reason]}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-subtle">
                    {REASON_LABELS[entry.reason]} · {formatRelative(entry.created_at)}
                  </span>
                </span>

                <span className="flex shrink-0 items-center gap-3">
                  <span
                    className={cn(
                      'num text-[13.5px] font-semibold',
                      entry.delta > 0 ? 'text-success-400' : 'text-fg',
                    )}
                  >
                    {entry.delta > 0 ? `+${entry.delta}` : entry.delta}
                  </span>
                  <span className="num hidden text-[11.5px] text-subtle sm:block">
                    {formatNumber(entry.balance_after)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ----------------------------------------------------------- receipts */}
      {purchases && purchases.length > 0 ? (
        <section>
          <h2 className="display-3">الفواتير</h2>
          <ul className="mt-5 divide-y divide-[var(--hairline)]">
            {purchases.map((purchase) => {
              const { amount, currency } = formatPrice(purchase.amount_minor);
              return (
                <li key={purchase.id} className="flex flex-wrap items-center gap-4 py-3.5">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-medium">
                      {purchase.kind === 'subscription' ? 'اشتراك' : 'حزمة كريدت'} · {purchase.item}
                    </span>
                    <span className="mt-0.5 block text-[11px] text-subtle">
                      {formatDateMedium(purchase.created_at)} ·{' '}
                      {purchase.provider === 'demo' ? 'وضع تجريبي' : purchase.provider}
                    </span>
                  </span>
                  <CreditChip amount={purchase.credits} signed />
                  <span className="flex items-baseline gap-1 text-[12.5px] font-medium">
                    <span className="num">{amount}</span>
                    <span className="text-subtle">{currency}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* ------------------------------------------------------------- modal */}
      <Modal
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        title="إلغاء التجديد"
        description={plan.title}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmCancel(false)}>
              أبقِ الاشتراك
            </Button>
            <Button variant="danger" onClick={() => void cancel()} data-autofocus>
              ألغِ التجديد
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-[13px] leading-[1.85] text-muted">
            لن يُسحب منك مبلغ جديد، ويبقى اشتراكك عاملًا حتى نهاية المدة المدفوعة —
            {subscription ? ` ${formatDateMedium(subscription.current_period_end)}` : ''}. الرصيد
            الذي في محفظتك الآن يبقى لك ولا ينتهي.
          </p>
          <p className="rounded-xl bg-sunken px-3.5 py-3 text-[12px] leading-[1.7] text-subtle">
            التحديات التي فتحتها تبقى مفتوحة إلى الأبد، بشرحها وبنقدها. ما يتوقف هو الرصيد الشهري
            الجديد.
          </p>
        </div>
      </Modal>
    </div>
  );
}

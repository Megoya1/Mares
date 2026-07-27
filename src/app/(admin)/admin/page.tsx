'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { ButtonLink } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { SkeletonCard } from '@/components/ui/skeleton';
import {
  Alert,
  ArrowNext,
  Check,
  Flame,
  Layers,
  Target,
  Users,
} from '@/components/ui/icons';
import { useRepo } from '@/hooks/use-repo';
import { getCohortOverview, getLearners } from '@/lib/data/admin';
import { TRACKS } from '@/lib/data/curriculum';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

/* -------------------------------------------------------------------------- */
/* Metric — a big number over a rule, not a card in a card                    */
/* -------------------------------------------------------------------------- */

function Metric({
  label,
  value,
  hint,
  tone = 'default',
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: 'default' | 'accent' | 'warn' | 'success';
}) {
  const tones = {
    default: 'text-fg',
    accent: 'text-accent-ink',
    warn: 'text-warn-400',
    success: 'text-success-400',
  } as const;

  return (
    <div className="hairline-t pt-4">
      <p className="overline">{label}</p>
      <p className={cn('mt-1.5 num text-[clamp(1.75rem,4vw,2.5rem)] leading-none font-semibold', tones[tone])}>
        {value}
      </p>
      {hint ? <p className="mt-1.5 text-[11.5px] text-subtle">{hint}</p> : null}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Drop-off curve                                                             */
/* -------------------------------------------------------------------------- */

function Funnel({ data, total }: { data: { day: number; delivered: number }[]; total: number }) {
  const max = Math.max(total, 1);

  return (
    <div>
      <div className="flex items-end gap-1.5" style={{ height: 132 }}>
        {data.map((point) => {
          const ratio = point.delivered / max;
          const isMilestone = point.day === 7 || point.day === 14;
          return (
            <div key={point.day} className="group relative flex flex-1 flex-col items-center gap-1.5">
              <motion.div
                initial={{ height: 0 }}
                animate={{ height: `${Math.max(ratio * 100, 2)}%` }}
                transition={{ duration: 0.6, delay: point.day * 0.02, ease: [0.16, 1, 0.3, 1] }}
                className={cn(
                  'w-full rounded-t-[3px]',
                  isMilestone ? 'bg-accent' : 'bg-fg/22 group-hover:bg-fg/34',
                )}
                style={{ minHeight: 3 }}
              />
              <span className="num text-[9.5px] text-subtle">{point.day}</span>

              {/* Hover readout, positioned above the bar. */}
              <span className="pointer-events-none absolute -top-7 hidden rounded-md bg-fg px-2 py-1 text-[10.5px] text-canvas group-hover:block">
                <span className="num">{point.delivered}</span>
              </span>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-[11.5px] leading-5 text-subtle">
        عدد المتدربين الذين وصلوا كل يوم. الأعمدة الليمونية هي محطات التقييم (٧ و ١٤) — وهي حيث
        يتوقع أي سبرنت أكبر تسرّب.
      </p>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Page                                                                       */
/* -------------------------------------------------------------------------- */

export default function AdminOverviewPage() {
  const { data: overview, loading } = useRepo(() => getCohortOverview(), []);
  const { data: learners } = useRepo(() => getLearners(), []);

  if (loading || !overview) {
    return (
      <div className="space-y-4">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  const atRisk = (learners ?? []).filter((l) => l.atRisk).slice(0, 5);

  return (
    <div className="space-y-9">
      {/* ------------------------------------------------------------- header */}
      <header>
        <p className="overline">الدفعة الأولى · استوديو Design OS</p>
        <h1 className="display-2 mt-2">نظرة عامة</h1>
        <p className="measure mt-3 text-[14.5px] leading-[1.85] text-muted">
          ما يحتاج قرارك اليوم، وأين يتسرّب المتدربون من السبرنت.
        </p>
      </header>

      {/* ------------------------------------------------------------ metrics */}
      <section className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
        <Metric
          label="متدربون في الدفعة"
          value={formatNumber(overview.learners)}
          hint={`${formatNumber(overview.active7d)} نشط خلال ٧ أيام`}
        />
        <Metric
          label="بانتظار مراجعتك"
          value={formatNumber(overview.awaitingReview)}
          hint={overview.awaitingReview > 0 ? 'كل يوم تأخير يكسر سلسلة متدرب' : 'القائمة فارغة'}
          tone={overview.awaitingReview > 0 ? 'warn' : 'success'}
        />
        <Metric
          label="متعرّضون للتسرّب"
          value={formatNumber(overview.atRisk)}
          hint="لا تسليم منذ ٣ أيام أو أكثر"
          tone={overview.atRisk > 0 ? 'warn' : 'success'}
        />
        <Metric
          label="متوسط التقييم"
          value={overview.avgScore != null ? `${overview.avgScore}` : '—'}
          hint={`${formatNumber(overview.approvedTotal)} عمل مقبول من ${formatNumber(overview.deliveredTotal)} تسليم`}
          tone="accent"
        />
      </section>

      {/* ------------------------------------------------------------- action */}
      {overview.awaitingReview > 0 ? (
        <section className="panel flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="flex items-start gap-3.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-wash text-accent-ink">
              <Target className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="title">
                <span className="num">{overview.awaitingReview}</span> تسليم ينتظر حكمك
              </p>
              <p className="mt-1 text-[12.5px] text-muted">
                المراجعة هي المنتج. المتدرب الذي لا يُنقد عمله يتوقف عن التسليم.
              </p>
            </div>
          </div>
          <ButtonLink href="/admin/review" size="md" trailing={<ArrowNext className="size-4" />}>
            ابدأ المراجعة
          </ButtonLink>
        </section>
      ) : (
        <section className="panel flex items-center gap-3.5 p-5">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-success-500/14 text-success-400">
            <Check className="size-5" />
          </span>
          <div>
            <p className="title">قائمة المراجعة فارغة</p>
            <p className="mt-1 text-[12.5px] text-muted">لا يوجد تسليم ينتظر حكمك الآن.</p>
          </div>
        </section>
      )}

      {/* --------------------------------------------------- funnel + tracks */}
      <section className="grid gap-8 lg:grid-cols-[1.35fr_1fr]">
        <div>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="title">منحنى التقدّم · ١٤ يومًا</h2>
            <Badge tone="neutral">كل المسارات</Badge>
          </div>
          <div className="mt-5">
            <Funnel data={overview.funnel} total={overview.learners} />
          </div>
        </div>

        <div>
          <h2 className="title">التوزيع على المسارات</h2>
          <div className="mt-5 space-y-5">
            {overview.byTrack.map((row) => {
              const pct = row.total > 0 ? Math.round((row.delivered / row.total) * 100) : 0;
              return (
                <div key={row.track} className="hairline-t pt-4">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-[13.5px] font-medium">{row.title}</p>
                    <p className="num text-[12px] text-subtle">{pct}%</p>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sunken">
                    <motion.div
                      className="h-full rounded-full bg-accent"
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: pct / 100 }}
                      transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                      style={{ transformOrigin: 'right center' }}
                    />
                  </div>
                  <p className="mt-2 flex items-center gap-3 text-[11.5px] text-subtle">
                    <span className="flex items-center gap-1.5">
                      <Users className="size-3.5" />
                      <span className="num">{row.learners}</span> متدرب
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Layers className="size-3.5" />
                      <span className="num">{row.delivered}</span>/
                      <span className="num">{row.total}</span> تسليم
                    </span>
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------ at risk */}
      {atRisk.length > 0 ? (
        <section>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="title flex items-center gap-2">
              <Alert className="size-4 text-warn-400" />
              يحتاجون تدخّلًا
            </h2>
            <Link
              href="/admin/learners"
              className="text-[12.5px] text-muted transition-colors hover:text-fg"
            >
              كل المتدربين
            </Link>
          </div>

          <ul className="mt-4 divide-y divide-[var(--hairline)]">
            {atRisk.map((learner) => (
              <li key={learner.id} className="flex flex-wrap items-center gap-4 py-3.5">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-raised text-[13px] font-semibold text-muted">
                  {learner.initial}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-medium">{learner.name}</span>
                  <span className="mt-0.5 block text-[11.5px] text-subtle">
                    {TRACKS[learner.track].title} · اليوم{' '}
                    <span className="num">{learner.currentDay}</span>
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-3">
                  {learner.streak > 0 ? (
                    <Badge tone="credit" icon={<Flame className="size-3" />}>
                      <span className="num">{learner.streak}</span>
                    </Badge>
                  ) : null}
                  <Badge tone="warn">
                    آخر نشاط قبل <span className="num">{learner.lastActiveDaysAgo}</span> يوم
                  </Badge>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Card, CardBody, EmptyState } from '@/components/ui/card';
import { Badge, CreditChip } from '@/components/ui/badge';
import { ButtonLink } from '@/components/ui/button';
import { ProgressRing } from '@/components/ui/progress';
import { SkeletonCard } from '@/components/ui/skeleton';
import { SprintTimeline } from '@/components/sprint/sprint-timeline';
import { TaskRow } from '@/components/sprint/task-row';
import { TrackSwitcher } from '@/components/sprint/track-switcher';
import { UnlockButton } from '@/components/billing/unlock-button';
import {
  ArrowNext,
  Calendar,
  Check,
  Clock,
  Coin,
  Flame,
  Lock,
  Target,
  Trophy,
  Users,
} from '@/components/ui/icons';
import { useRepo } from '@/hooks/use-repo';
import { useNow } from '@/hooks/use-external';
import { getActiveTrack, getBoard, getSessions } from '@/lib/data/repo';
import { getBillingState } from '@/lib/data/billing';
import { TRACKS, type TrackSlug } from '@/lib/data/curriculum';
import { metaGet } from '@/lib/offline/db';
import {
  daysLabel,
  formatDateMedium,
  formatNumber,
  formatRelative,
  formatTimeRange,
} from '@/lib/format';
import { cn } from '@/lib/utils';

/* -------------------------------------------------------------------------- */
/* Figure — a number on a rule, not a card in a card                          */
/* -------------------------------------------------------------------------- */

function Figure({
  label,
  value,
  hint,
  tone = 'default',
  href,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: 'default' | 'credit' | 'accent' | 'warn';
  href?: string;
}) {
  const tones = {
    default: 'text-fg',
    credit: 'text-credit-400',
    accent: 'text-accent-ink',
    warn: 'text-warn-400',
  } as const;

  const body = (
    <>
      <p className="overline">{label}</p>
      <p className={cn('num mt-1.5 text-[1.75rem] leading-none font-semibold', tones[tone])}>
        {value}
      </p>
      {hint ? <p className="mt-1.5 text-[11.5px] leading-4 text-subtle">{hint}</p> : null}
    </>
  );

  if (href) {
    return (
      <Link href={href} className="hairline-t group block pt-4">
        {body}
        <span className="mt-1.5 flex items-center gap-1 text-[11px] text-subtle transition-colors group-hover:text-fg">
          التفاصيل
          <ArrowNext className="size-3" />
        </span>
      </Link>
    );
  }

  return <div className="hairline-t pt-4">{body}</div>;
}

/* -------------------------------------------------------------------------- */
/* Page                                                                       */
/* -------------------------------------------------------------------------- */

export default function DashboardPage() {
  const { data: storedTrack } = useRepo(() => getActiveTrack(), []);
  // `null` follows whatever the learner last chose; a click overrides it for the
  // session without writing to storage on every glance.
  const [viewTrack, setViewTrack] = useState<TrackSlug | null>(null);
  const track = viewTrack ?? storedTrack ?? null;

  const { data: board, loading } = useRepo(
    () => (track ? getBoard(track) : Promise.resolve(null)),
    [track],
  );
  const { data: billing } = useRepo(() => getBillingState(), []);
  const { data: sessions } = useRepo(() => getSessions(), []);
  const { data: name } = useRepo(() => metaGet<string>('user.name'), []);

  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const now = useNow(60_000);

  const activeDayNumber = selectedDay ?? board?.currentDay ?? 1;

  const active = useMemo(
    () => board?.days.find((d) => d.day.day_number === activeDayNumber) ?? null,
    [board, activeDayNumber],
  );

  const nextSession = useMemo(
    () =>
      sessions
        ?.filter((s) => s.status !== 'ended' && s.status !== 'canceled')
        .find((s) => new Date(s.starts_at).getTime() > now) ?? null,
    [sessions, now],
  );

  /* The next thing to actually do: the first reached day that is unfinished. */
  const nextUp = useMemo(() => {
    if (!board) return null;
    for (const day of board.days) {
      if (!day.unlocked) continue;
      const row = day.rows.find(
        (r) =>
          !r.submission_status ||
          !['submitted', 'in_review', 'approved'].includes(r.submission_status),
      );
      if (row) return row;
    }
    return null;
  }, [board]);

  if (loading || !board || !track) {
    return (
      <div className="space-y-5">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  const meta = TRACKS[track];
  const progressPct =
    board.totalTasks > 0 ? Math.round((board.completedTasks / board.totalTasks) * 100) : 0;
  const firstName = (name ?? '').trim().split(' ')[0];

  return (
    <div className="space-y-8">
      {/* ------------------------------------------------------------- header */}
      <motion.header
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      >
        <p className="overline">
          {firstName ? `${firstName} · مسارك الحالي` : 'مسارك الحالي'}
        </p>

        <div className="mt-2 flex flex-wrap items-end justify-between gap-6">
          <div className="min-w-0">
            <h1 className="display-2">{meta.title}</h1>
            <p className="measure mt-2.5 text-[14px] leading-[1.8] text-muted">{meta.subtitle}</p>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Badge tone="accent">
                اليوم <span className="num">{board.currentDay}</span> من{' '}
                <span className="num">14</span>
              </Badge>
              <Badge tone="neutral" icon={<Calendar className="size-3.5" />}>
                بدأ {formatRelative(`${board.startedOn}T09:00:00`)}
              </Badge>
              {board.streak > 0 ? (
                <Badge tone="credit" icon={<Flame className="size-3.5" />}>
                  <span className="num">{board.streak}</span> {daysLabel(board.streak)} متتابعة
                </Badge>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-5">
            <ProgressRing value={board.completedTasks} max={board.totalTasks} size={76} thickness={6}>
              <span className="num text-[15px] font-bold">{`${progressPct}%`}</span>
            </ProgressRing>
            <div className="hidden sm:block">
              <p className="overline">مُسلَّم</p>
              <p className="num mt-1 text-2xl font-semibold">
                {board.completedTasks}/{board.totalTasks}
              </p>
              <p className="mt-1 text-[11.5px] text-subtle">
                <span className="num">{board.purchasedCount}</span> يوم مفتوح
              </p>
            </div>
          </div>
        </div>
      </motion.header>

      {/* ------------------------------------------------------------- tracks */}
      <TrackSwitcher active={track} onSelect={setViewTrack} />

      {/* ------------------------------------------------------- next action */}
      <section className="panel flex flex-wrap items-center justify-between gap-4 p-5">
        {nextUp ? (
          <>
            <div className="flex min-w-0 items-start gap-3.5">
              <span
                className={cn(
                  'grid size-10 shrink-0 place-items-center rounded-xl',
                  nextUp.purchased
                    ? 'bg-accent-wash text-accent-ink'
                    : 'bg-credit-500/12 text-credit-400',
                )}
              >
                {nextUp.purchased ? <Target className="size-5" /> : <Coin className="size-5" />}
              </span>
              <div className="min-w-0">
                <p className="overline">
                  {nextUp.purchased ? 'التالي في الدور' : 'التحدي التالي — غير مفتوح'}
                </p>
                <p className="title mt-1 truncate">{nextUp.task_title}</p>
                <p className="mt-1 text-[12px] text-muted">{nextUp.skill_objective}</p>
              </div>
            </div>

            {nextUp.purchased ? (
              <ButtonLink
                href={nextUp.is_day_one_shock ? '/onboarding' : `/task/${nextUp.task_id}`}
                size="md"
                trailing={<ArrowNext className="size-4" />}
              >
                افتح البريف
              </ButtonLink>
            ) : (
              <UnlockButton
                taskId={nextUp.task_id}
                title={nextUp.task_title}
                creditCost={nextUp.credit_cost}
              />
            )}
          </>
        ) : (
          <>
            <div className="flex items-start gap-3.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-success-500/14 text-success-400">
                <Check className="size-5" />
              </span>
              <div>
                <p className="title">كل ما فُتح، سُلِّم</p>
                <p className="mt-1 text-[12.5px] text-muted">
                  اليوم القادم يُفتح غدًا. حوّل ما أنجزته إلى دراسة حالة الآن.
                </p>
              </div>
            </div>
            <ButtonLink href="/portfolio" size="md" variant="secondary">
              صدّر ملف أعمالك
            </ButtonLink>
          </>
        )}
      </section>

      {/* ------------------------------------------------------------ figures */}
      <section className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
        <Figure
          label="رصيد الكريدت"
          value={formatNumber(billing?.balance ?? 0)}
          hint={billing?.active ? billing.plan.title : 'بلا اشتراك — اشترِ رصيدًا أو اشترك'}
          tone="credit"
          href="/wallet"
        />
        <Figure
          label="لإكمال المسار"
          value={formatNumber(board.creditsRemaining)}
          hint={
            board.creditsRemaining === 0
              ? 'المسار كله مفتوح'
              : `صرفت ${formatNumber(board.creditsSpent)} حتى الآن`
          }
          tone={
            billing && board.creditsRemaining > billing.balance ? 'warn' : 'default'
          }
        />
        <Figure
          label="سلسلة الأيام"
          value={formatNumber(board.streak)}
          hint={board.streak > 0 ? 'لا تكسرها اليوم' : 'سلّم مهمة لتبدأ السلسلة'}
          tone={board.streak > 0 ? 'accent' : 'default'}
        />
        <Figure
          label="الجلسة القادمة"
          value={nextSession ? formatRelative(nextSession.starts_at) : '—'}
          hint={nextSession?.director_name ?? 'لا جلسات مجدولة'}
          href={nextSession ? '/review-room' : undefined}
        />
      </section>

      {/* --------------------------------------------------------- timeline */}
      <SprintTimeline
        days={board.days}
        currentDay={board.currentDay}
        selected={activeDayNumber}
        onSelect={setSelectedDay}
      />

      {/* -------------------------------------------------------- day panel */}
      {active ? (
        <motion.section
          key={active.day.id}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <p className="overline">
                اليوم <span className="num">{active.day.day_number}</span>
              </p>
              <h2 className="display-3 mt-1.5 flex flex-wrap items-center gap-2.5">
                {active.day.title}
                {active.day.is_milestone ? <Badge tone="warn">محطة تقييم</Badge> : null}
                {!active.unlocked ? (
                  <Badge tone="neutral" icon={<Lock className="size-3" />}>
                    لم يُفتح بعد
                  </Badge>
                ) : null}
              </h2>
              {active.day.theme ? (
                <p className="measure mt-2 text-[13.5px] leading-[1.8] text-muted">
                  {active.day.theme}
                </p>
              ) : null}
            </div>

            <div className="flex items-center gap-3">
              <span className="text-[12px] text-subtle">
                <span className="num">{active.completedCount}</span>/
                <span className="num">{active.totalCount}</span> مُسلَّم
              </span>
              {active.creditsToUnlock > 0 ? <CreditChip amount={active.creditsToUnlock} /> : null}
            </div>
          </div>

          <Card className="mt-5">
            <CardBody>
              {!active.unlocked ? (
                <div className="guide mb-4 ps-4">
                  <p className="flex items-center gap-2 text-[13px] font-medium text-warn-400">
                    <Clock className="size-4" />
                    {active.day.is_milestone
                      ? 'محطة التقييم تحتاج تسليم اليوم السابق'
                      : `يُفتح ${formatDateMedium(
                          new Date(
                            new Date(`${board.startedOn}T00:00:00`).getTime() +
                              active.day.unlock_offset * 86_400_000,
                          ),
                        )}`}
                  </p>
                  <p className="measure mt-2 text-[12.5px] leading-[1.8] text-subtle">
                    يوم واحد كل يوم. هذا ليس قيدًا تقنيًا — إنه كيف تعمل الاستوديوهات: تسليم واحد،
                    مراجعة، ثم التالي.
                  </p>
                </div>
              ) : null}

              <div className="space-y-2.5">
                {active.rows.length > 0 ? (
                  active.rows.map((row) => <TaskRow key={row.task_id} row={row} />)
                ) : (
                  <EmptyState
                    title="لا مهام في هذا اليوم"
                    body="هذا اليوم مخصّص للمراجعة الذاتية."
                  />
                )}
              </div>

              {/* Paywall, in place, only once the day is actually reachable. */}
              {active.unlocked && !active.purchased && active.creditsToUnlock > 0 ? (
                <div className="hairline-t mt-4 flex flex-wrap items-center justify-between gap-4 pt-4">
                  <p className="measure-tight text-[12.5px] leading-[1.75] text-muted">
                    هذا اليوم غير مفتوح. سعره يشمل البريف وفيديو الشرح والتدقيق الآلي ونقد ماجد
                    المكتوب.
                  </p>
                  {active.rows[0] ? (
                    <UnlockButton
                      taskId={active.rows[0].task_id}
                      title={active.rows[0].task_title}
                      creditCost={active.rows[0].credit_cost}
                    />
                  ) : null}
                </div>
              ) : null}
            </CardBody>
          </Card>
        </motion.section>
      ) : null}

      {/* --------------------------------------------------------- teasers */}
      <section className="grid gap-6 lg:grid-cols-2">
        {nextSession ? (
          <div className="hairline-t pt-5">
            <p className="overline">غرفة المراجعة المباشرة</p>
            <h3 className="title mt-1.5">{nextSession.title}</h3>
            <p className="mt-1.5 text-[12.5px] text-muted">
              {nextSession.director_name} · {nextSession.director_role}
            </p>
            <p className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-subtle">
              <span>{formatDateMedium(nextSession.starts_at)}</span>
              <span className="num">
                {formatTimeRange(nextSession.starts_at, nextSession.ends_at)}
              </span>
            </p>
            <Link
              href="/review-room"
              className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] text-accent-ink transition-opacity hover:opacity-75"
            >
              تفاصيل الجلسة
              <ArrowNext className="size-3.5" />
            </Link>
          </div>
        ) : null}

        <div className="hairline-t pt-5">
          <p className="overline">مصدّر الأعمال</p>
          <h3 className="title mt-1.5 flex items-center gap-2">
            <Trophy className="size-4 text-credit-400" />
            حوّل تسليماتك إلى دراسة حالة
          </h3>
          <p className="measure mt-1.5 text-[12.5px] leading-[1.8] text-muted">
            اجمع المهام المقبولة في ملف واحد — PDF للطباعة أو رابط عام تُرسله لمن يوظّف. هذا هو ما
            تكسبه فعليًا من إنهاء التحديات.
          </p>
          <Link
            href="/portfolio"
            className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] text-accent-ink transition-opacity hover:opacity-75"
          >
            افتح المصدّر
            <ArrowNext className="size-3.5" />
          </Link>
        </div>
      </section>

      {/* Kept out of the figure grid: an attendance number is not a metric. */}
      {nextSession ? null : (
        <p className="flex items-center gap-2 text-[12px] text-subtle">
          <Users className="size-3.5" />
          لا جلسات مجدولة حاليًا — تُعلن الجلسة القادمة في غرفة المراجعة.
        </p>
      )}
    </div>
  );
}

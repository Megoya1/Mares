'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Card, CardBody, CardHeader, EmptyState, Eyebrow, Stat } from '@/components/ui/card';
import { Badge, CreditChip } from '@/components/ui/badge';
import { ButtonLink } from '@/components/ui/button';
import { ProgressRing } from '@/components/ui/progress';
import { SkeletonCard } from '@/components/ui/skeleton';
import { SprintTimeline } from '@/components/sprint/sprint-timeline';
import { TaskRow } from '@/components/sprint/task-row';
import {
  Calendar,
  Check,
  Clock,
  Coin,
  ExternalLink,
  Flame,
  Layers,
  Lock,
  Target,
  Trophy,
  Users,
} from '@/components/ui/icons';
import { useRepo } from '@/hooks/use-repo';
import { useNow } from '@/hooks/use-external';
import { getBoard, getCredits, getSessions, getSprint } from '@/lib/data/repo';
import { metaGet } from '@/lib/offline/db';
import {
  daysLabel,
  formatDateMedium,
  formatNumber,
  formatRelative,
  formatTimeRange,
  tasksLabel,
} from '@/lib/format';

export default function DashboardPage() {
  const { data: board, loading } = useRepo(() => getBoard(), []);
  const { data: credits } = useRepo(() => getCredits(), []);
  const { data: sessions } = useRepo(() => getSessions(), []);
  const { data: name } = useRepo(() => metaGet<string>('user.name'), []);
  const sprint = getSprint();

  // `null` means "follow the sprint", so the landing day needs no effect —
  // it is derived from the board on every render.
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

  const openTask = useMemo(() => {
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

  if (loading || !board) {
    return (
      <div className="space-y-5">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  const progressPct =
    board.totalTasks > 0 ? Math.round((board.completedTasks / board.totalTasks) * 100) : 0;
  const firstName = (name ?? '').trim().split(' ')[0];

  return (
    <div className="space-y-5">
      {/* ------------------------------------------------------------- hero */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="panel relative overflow-hidden p-5 sm:p-6"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 start-1/3 size-72 rounded-full opacity-20 blur-3xl"
          style={{ background: 'radial-gradient(circle, oklch(62% 0.215 285), transparent 70%)' }}
        />

        <div className="relative flex flex-wrap items-start justify-between gap-6">
          <div className="min-w-0 flex-1">
            <Eyebrow>{firstName ? `أهلًا ${firstName} · استوديو Design OS` : 'استوديو Design OS'}</Eyebrow>
            <h1 className="mt-2 text-[clamp(1.35rem,3.6vw,1.9rem)] leading-tight font-bold tracking-tight">
              {sprint.title}
            </h1>
            <p className="mt-2 max-w-xl text-[13.5px] leading-6 text-muted">{sprint.subtitle}</p>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Badge tone="brand" icon={<Layers className="size-3.5" />}>
                اليوم <span className="num">{board.currentDay}</span> من{' '}
                <span className="num">{sprint.duration_days}</span>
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
            <ProgressRing value={board.completedTasks} max={board.totalTasks} size={78} thickness={6}>
              <span className="num text-[15px] font-bold">{`${progressPct}%`}</span>
            </ProgressRing>
            <div className="hidden sm:block">
              <p className="text-[11.5px] text-subtle">مهام مُسلَّمة</p>
              <p className="num mt-0.5 text-2xl font-semibold">
                {board.completedTasks}/{board.totalTasks}
              </p>
              <p className="mt-0.5 text-[11.5px] text-subtle">
                {tasksLabel(board.totalTasks - board.completedTasks)} متبقية
              </p>
            </div>
          </div>
        </div>

        {openTask ? (
          <div className="hairline-t relative mt-5 flex flex-wrap items-center justify-between gap-3 pt-4">
            <div className="min-w-0">
              <p className="text-[11.5px] text-subtle">المهمة التالية</p>
              <p className="mt-0.5 truncate text-[14px] font-medium">{openTask.task_title}</p>
            </div>
            <ButtonLink
              href={openTask.is_day_one_shock ? '/onboarding' : `/task/${openTask.task_id}`}
              size="md"
            >
              افتح البريف
            </ButtonLink>
          </div>
        ) : (
          <div className="hairline-t relative mt-5 flex flex-wrap items-center justify-between gap-3 pt-4">
            <p className="flex items-center gap-2 text-[13.5px] text-success-400">
              <Check className="size-4" />
              كل المهام المتاحة مُسلَّمة. اليوم القادم يُفتح غدًا.
            </p>
            <ButtonLink href="/portfolio" size="md" variant="secondary">
              صدّر ملف أعمالك
            </ButtonLink>
          </div>
        )}
      </motion.section>

      {/* ------------------------------------------------------------ stats */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="رصيد الكريدت"
          value={formatNumber(credits?.balance ?? 0)}
          hint={`كسبت ${formatNumber(credits?.lifetimeEarned ?? 0)} · صرفت ${formatNumber(credits?.lifetimeSpent ?? 0)}`}
          icon={<Coin className="size-[18px]" />}
          tone="credit"
        />
        <Stat
          label="سلسلة الأيام"
          value={formatNumber(board.streak)}
          hint={board.streak > 0 ? 'لا تكسرها اليوم' : 'سلّم مهمة لتبدأ السلسلة'}
          icon={<Flame className="size-[18px]" />}
          tone={board.streak > 0 ? 'brand' : 'default'}
        />
        <Stat
          label="كريدت من المهام"
          value={formatNumber(board.creditsEarnedFromTasks)}
          hint={`من أصل ${formatNumber(board.days.reduce((s, d) => s + d.creditsAvailable, 0))} متاح`}
          icon={<Target className="size-[18px]" />}
          tone="success"
        />
        <Stat
          label="الجلسة القادمة"
          value={nextSession ? formatRelative(nextSession.starts_at) : '—'}
          hint={nextSession?.director_name ?? 'لا جلسات مجدولة'}
          icon={<Users className="size-[18px]" />}
          tone="brand"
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
          <Card>
            <CardHeader
              icon={
                active.day.is_milestone ? (
                  <Target className="size-[18px]" />
                ) : (
                  <span className="num text-[13px] font-semibold">{active.day.day_number}</span>
                )
              }
              title={
                <span className="flex items-center gap-2">
                  {active.day.title}
                  {active.day.is_milestone ? <Badge tone="warn">محطة تقييم</Badge> : null}
                  {!active.unlocked ? (
                    <Badge tone="neutral" icon={<Lock className="size-3" />}>
                      مقفل
                    </Badge>
                  ) : null}
                </span>
              }
              subtitle={
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span>{active.day.theme}</span>
                  <span className="text-subtle">·</span>
                  <span>
                    <span className="num">{active.completedCount}</span>/
                    <span className="num">{active.totalCount}</span> مُسلَّم
                  </span>
                </span>
              }
              action={
                active.creditsAvailable > 0 ? (
                  <CreditChip amount={active.creditsAvailable} signed />
                ) : null
              }
            />

            <CardBody>
              {!active.unlocked ? (
                <div className="rounded-xl bg-sunken px-4 py-4">
                  <p className="flex items-center gap-2 text-[13px] font-medium text-warn-400">
                    <Clock className="size-4" />
                    {active.day.is_milestone
                      ? 'محطة التقييم تحتاج تسليم اليوم السابق'
                      : `يُفتح بعد ${formatDateMedium(
                          new Date(
                            new Date(`${board.startedOn}T00:00:00`).getTime() +
                              active.day.unlock_offset * 86_400_000,
                          ),
                        )}`}
                  </p>
                  <p className="mt-2 text-[12.5px] leading-6 text-subtle">
                    يوم واحد كل يوم. هذا ليس قيدًا تقنيًا — إنه كيف تعمل الاستوديوهات: تسليم واحد،
                    مراجعة، ثم التالي.
                  </p>
                </div>
              ) : null}

              <div className={active.unlocked ? 'space-y-2.5' : 'mt-3 space-y-2.5'}>
                {active.rows.length > 0 ? (
                  active.rows.map((row) => <TaskRow key={row.task_id} row={row} />)
                ) : (
                  <EmptyState
                    title="لا مهام في هذا اليوم"
                    body="هذا اليوم مخصّص للمراجعة الذاتية."
                  />
                )}
              </div>
            </CardBody>
          </Card>
        </motion.section>
      ) : null}

      {/* ------------------------------------------------------- teasers */}
      <section className="grid gap-3 lg:grid-cols-2">
        {nextSession ? (
          <Card interactive className="p-5">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <Eyebrow>غرفة المراجعة المباشرة</Eyebrow>
                <h3 className="mt-1.5 truncate text-[15px] font-semibold">{nextSession.title}</h3>
                <p className="mt-1.5 text-[12.5px] text-muted">
                  {nextSession.director_name} · {nextSession.director_role}
                </p>
                <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-subtle">
                  <span>{formatDateMedium(nextSession.starts_at)}</span>
                  <span className="num">{formatTimeRange(nextSession.starts_at, nextSession.ends_at)}</span>
                </p>
              </div>
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-500/12 text-brand-400">
                <Users className="size-5" />
              </span>
            </div>
            <div className="mt-4">
              <ButtonLink href="/review-room" variant="secondary" size="sm">
                تفاصيل الجلسة
              </ButtonLink>
            </div>
          </Card>
        ) : null}

        <Card interactive className="p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <Eyebrow>مصدّر الأعمال</Eyebrow>
              <h3 className="mt-1.5 text-[15px] font-semibold">
                حوّل تسليماتك إلى دراسة حالة
              </h3>
              <p className="mt-1.5 text-[12.5px] leading-6 text-muted">
                اجمع المهام المقبولة في ملف واحد — PDF للطباعة أو رابط عام تُرسله لمن يوظّف.
              </p>
            </div>
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-credit-500/12 text-credit-400">
              <Trophy className="size-5" />
            </span>
          </div>
          <div className="mt-4 flex items-center gap-2.5">
            <ButtonLink href="/portfolio" variant="secondary" size="sm">
              افتح المصدّر
            </ButtonLink>
            <Link
              href="/portfolio#preview"
              className="flex items-center gap-1.5 text-[12.5px] text-subtle transition-colors hover:text-fg"
            >
              معاينة
              <ExternalLink className="size-3.5" />
            </Link>
          </div>
        </Card>
      </section>
    </div>
  );
}

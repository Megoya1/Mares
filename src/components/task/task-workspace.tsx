'use client';

import { useEffect, useMemo } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Card, CardBody, Eyebrow } from '@/components/ui/card';
import { Badge, CreditChip, SubmissionBadge, SyncBadge, TaskKindBadge } from '@/components/ui/badge';
import { ButtonLink } from '@/components/ui/button';
import { Markdown } from '@/components/ui/markdown';
import { SkeletonCard } from '@/components/ui/skeleton';
import { WorkPanel } from '@/components/task/work-panel';
import { ArrowPrev, Clock, FileText, Layers } from '@/components/ui/icons';
import { useRepo } from '@/hooks/use-repo';
import { ensureDraft, getBoard, getSubmissionForTask, getTask } from '@/lib/data/repo';
import { formatMinutes } from '@/lib/format';

/**
 * The reading half of the workspace, plus the layout that pairs it with
 * `WorkPanel`. Client-side because every read resolves from IndexedDB, which is
 * what lets a brief open with no network.
 */
export function TaskWorkspace({ taskId }: { taskId: string }) {
  const { data: task, loading } = useRepo(() => getTask(taskId), [taskId]);
  const { data: submission } = useRepo(() => getSubmissionForTask(taskId), [taskId]);
  const { data: board } = useRepo(() => getBoard(), []);

  /* A draft row must exist before files can be attached to it. */
  useEffect(() => {
    if (taskId) void ensureDraft(taskId);
  }, [taskId]);

  const dayInfo = useMemo(
    () => board?.days.find((d) => d.rows.some((r) => r.task_id === taskId)) ?? null,
    [board, taskId],
  );

  if (loading || !task) {
    return (
      <div className="space-y-4">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  const spec = task.deliverable_spec;
  const requiredCount = spec.count ?? 1;

  return (
    <div className="space-y-4">
      {/* --------------------------------------------------------- breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/dashboard"
          className="flex items-center gap-1.5 text-[12.5px] text-muted transition-colors hover:text-fg"
        >
          <ArrowPrev className="size-4" />
          متتبّع السبرنت
        </Link>

        <div className="flex items-center gap-2">
          {submission ? <SubmissionBadge status={submission.status} /> : null}
          {submission && submission.sync_status !== 'synced' ? (
            <SyncBadge status={submission.sync_status} />
          ) : null}
        </div>
      </div>

      {/* -------------------------------------------------------- split view */}
      <div className="grid gap-4 lg:grid-cols-[1.02fr_0.98fr] lg:items-start">
        {/*
          Brief first in DOM order: under dir="rtl" that puts it on the right,
          where the eye starts. The workspace sits to its left.
        */}
        <motion.div
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="lg:sticky lg:top-24"
        >
          <Card>
            <div className="hairline-b flex items-start gap-3.5 px-5 py-4">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-500/12 text-[16px] font-bold text-brand-400">
                {task.client_logo_hint ?? 'D'}
              </span>
              <div className="min-w-0 flex-1">
                <Eyebrow>بريف عميل</Eyebrow>
                <p className="mt-0.5 truncate text-[14px] font-semibold">{task.client_name}</p>
              </div>
              <TaskKindBadge kind={task.kind} />
            </div>

            <div className="px-5 pt-4">
              <h1 className="text-[clamp(1.2rem,3vw,1.5rem)] leading-tight font-bold tracking-tight">
                {task.title}
              </h1>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                {dayInfo ? (
                  <Badge tone="neutral" icon={<Layers className="size-3.5" />}>
                    اليوم <span className="num">{dayInfo.day.day_number}</span> · {dayInfo.day.title}
                  </Badge>
                ) : null}
                <Badge tone="neutral" icon={<Clock className="size-3.5" />}>
                  {formatMinutes(task.estimated_minutes)}
                </Badge>
                {task.credit_reward > 0 ? <CreditChip amount={task.credit_reward} signed /> : null}
              </div>
            </div>

            <CardBody className="pt-5">
              <Markdown source={task.client_brief} />

              {/* Deliverable spec — the literal contract for this task. */}
              <div className="mt-6 rounded-xl bg-sunken p-4">
                <p className="flex items-center gap-2 text-[12.5px] font-semibold">
                  <FileText className="size-4 text-brand-400" />
                  المخرَج المطلوب
                </p>
                <dl className="mt-3 grid gap-2.5 sm:grid-cols-2">
                  {[
                    ['الصيغة', spec.format ?? '—'],
                    ['العدد', String(requiredCount)],
                    ...(spec.dimensions ? [['المقاس', spec.dimensions]] : []),
                    ...(spec.pages ? [['الصفحات', String(spec.pages)]] : []),
                    ...(spec.accepts ? [['الملفات المقبولة', spec.accepts.join(', ')]] : []),
                  ].map(([label, value]) => (
                    <div key={label} className="min-w-0">
                      <dt className="text-[10.5px] text-subtle">{label}</dt>
                      <dd className="mt-0.5 truncate text-[12.5px] font-medium">{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </CardBody>
          </Card>
        </motion.div>

        {/*
          Keyed on the submission's client uuid: the panel initialises its form
          state from the row, so a different row must produce a fresh mount
          rather than an effect that copies values in.
        */}
        {submission ? (
          <WorkPanel key={submission.client_uuid} task={task} submission={submission} />
        ) : (
          <SkeletonCard />
        )}
      </div>

      <div className="flex justify-between gap-3 pt-2">
        <ButtonLink
          href="/dashboard"
          variant="ghost"
          size="sm"
          icon={<ArrowPrev className="size-4" />}
        >
          كل المهام
        </ButtonLink>
        <ButtonLink href="/review-room" variant="ghost" size="sm">
          موعد جلسة النقد القادمة
        </ButtonLink>
      </div>
    </div>
  );
}

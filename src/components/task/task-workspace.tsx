'use client';

import { useEffect, useMemo } from 'react';
import Link from 'next/link';
import { SubmissionBadge, SyncBadge } from '@/components/ui/badge';
import { ButtonLink } from '@/components/ui/button';
import { SkeletonCard } from '@/components/ui/skeleton';
import { WorkPanel } from '@/components/task/work-panel';
import { BriefPanel } from '@/components/task/brief-panel';
import { ArrowPrev } from '@/components/ui/icons';
import { useRepo } from '@/hooks/use-repo';
import {
  ensureDraft,
  getBoard,
  getSubmissionForTask,
  getTask,
  saveSubmission,
} from '@/lib/data/repo';
import { TRACKS } from '@/lib/data/curriculum';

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

  const trackTitle = board ? TRACKS[board.track].title : 'Design OS';

  if (loading || !task) {
    return (
      <div className="space-y-4">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }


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
        <BriefPanel
          task={task}
          dayNumber={dayInfo?.day.day_number ?? null}
          dayTitle={dayInfo?.day.title ?? null}
          trackTitle={trackTitle}
          chosenVariant={submission?.variant_choice ?? null}
          onChooseVariant={(id) =>
            void saveSubmission({ taskId: task.id, status: 'draft', variantChoice: id })
          }
          locked={
            submission?.status === 'approved' || submission?.status === 'in_review'
          }
        />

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

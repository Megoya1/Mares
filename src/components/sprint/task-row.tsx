'use client';

import Link from 'next/link';
import { Badge, CreditChip, SubmissionBadge, TaskKindBadge } from '@/components/ui/badge';
import { ChevronNext, Clock, Coin, Lock, Play, Unlock, Upload } from '@/components/ui/icons';
import { formatMinutes } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { SprintBoardRow } from '@/types/database';

/**
 * One task inside a day. Locked rows stay visible on purpose — seeing what is
 * coming is part of what makes a sprint feel like a sprint.
 */
export function TaskRow({ row }: { row: SprintBoardRow }) {
  const done =
    row.submission_status != null &&
    ['submitted', 'in_review', 'approved'].includes(row.submission_status);

  const body = (
    <>
      {/*
        Three states, not two. "Not reached yet" and "not paid for yet" look
        different because they are fixed differently — one by waiting, one by
        opening it — and a single padlock for both would send the learner to the
        wrong place.
      */}
      <span
        className={cn(
          'grid size-10 shrink-0 place-items-center rounded-xl',
          !row.unlocked
            ? 'bg-sunken text-subtle'
            : done
              ? 'bg-success-500/14 text-success-400'
              : !row.purchased
                ? 'bg-credit-500/12 text-credit-400'
                : 'bg-accent-wash text-accent-ink',
        )}
      >
        {!row.unlocked ? (
          <Lock className="size-[17px]" />
        ) : !row.purchased ? (
          <Coin className="size-[17px]" />
        ) : row.is_day_one_shock ? (
          <Play className="size-[17px]" />
        ) : (
          <Upload className="size-[17px]" />
        )}
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              'truncate text-[14px] font-medium',
              row.unlocked ? 'text-fg' : 'text-subtle',
            )}
          >
            {row.task_title}
          </span>
          <TaskKindBadge kind={row.task_kind} />
          {row.submission_status ? <SubmissionBadge status={row.submission_status} /> : null}
        </span>

        <span className="mt-1.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11.5px] text-subtle">
          {row.client_name ? <span className="truncate">{row.client_name}</span> : null}
          <span className="flex items-center gap-1">
            <Clock className="size-3.5" />
            {formatMinutes(row.estimated_minutes)}
          </span>
          {row.purchased ? (
            <span className="flex items-center gap-1 text-success-400">
              <Unlock className="size-3.5" />
              مفتوح
            </span>
          ) : null}
        </span>
      </span>

      <span className="flex shrink-0 items-center gap-2.5">
        {row.score != null ? (
          <Badge tone="success">
            <span className="num">{row.score}</span>/100
          </Badge>
        ) : !row.purchased && row.credit_cost > 0 ? (
          /* A price, not a prize: this is what opening the day costs. */
          <CreditChip amount={row.credit_cost} className="hidden sm:inline-flex" />
        ) : null}
        {row.unlocked ? <ChevronNext className="size-[18px] text-subtle" /> : null}
      </span>
    </>
  );

  const shell =
    'flex items-center gap-3.5 rounded-xl px-3.5 py-3.5 text-start transition-colors hairline';

  if (!row.unlocked) {
    return (
      <div
        className={cn(shell, 'cursor-not-allowed bg-sunken/60 opacity-75')}
        aria-disabled="true"
        title="هذا اليوم لم يُفتح بعد"
      >
        {body}
      </div>
    );
  }

  return (
    <Link
      href={row.is_day_one_shock ? '/onboarding' : `/task/${row.task_id}`}
      className={cn(shell, 'bg-raised hover:bg-sunken hover:ring-1 hover:ring-inset hover:ring-accent/28')}
    >
      {body}
    </Link>
  );
}

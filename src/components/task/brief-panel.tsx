'use client';

import { motion } from 'framer-motion';
import { Badge, CreditChip, TaskKindBadge } from '@/components/ui/badge';
import { Check, Clock, FileText, Layers, Target } from '@/components/ui/icons';
import { formatMinutes } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { CachedTask } from '@/lib/offline/db';
import type { TaskVariant } from '@/types/database';

/**
 * The brief.
 *
 * Composed from the four curriculum columns rather than rendered from a prose
 * blob, which is what lets the sheet stay the single source of truth:
 *
 *   الهدف المهاري   → what today trains
 *   مهمة الوكالة    → the assignment, one imperative line
 *   النماذج الثلاثة  → three client scenarios; the learner commits to one
 *   مخرج التسليم    → what must be handed in
 *
 * Choosing a scenario is a real commitment, not a filter: it is recorded on the
 * submission, shown to the art director in review, and printed in the case
 * study. So it is presented as a decision with weight, before the upload.
 */
export function BriefPanel({
  task,
  dayNumber,
  dayTitle,
  trackTitle,
  chosenVariant,
  onChooseVariant,
  locked,
}: {
  task: CachedTask;
  dayNumber: number | null;
  dayTitle: string | null;
  trackTitle: string;
  chosenVariant: string | null;
  onChooseVariant: (id: string) => void;
  locked: boolean;
}) {
  const variants: TaskVariant[] = task.variants ?? [];

  return (
    <motion.div
      initial={{ opacity: 0, x: 12 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      className="lg:sticky lg:top-24"
    >
      <article className="panel overflow-hidden">
        {/* ------------------------------------------------------------ header */}
        <div className="hairline-b relative overflow-hidden px-5 py-5">
          {dayNumber != null ? (
            <span aria-hidden className="numeral-xl pointer-events-none absolute -top-2 end-4 select-none">
              {String(dayNumber).padStart(2, '0')}
            </span>
          ) : null}

          <div className="relative">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="neutral" icon={<Layers className="size-3.5" />}>
                {trackTitle}
                {dayNumber != null ? (
                  <>
                    {' · اليوم '}
                    <span className="num">{dayNumber}</span>
                  </>
                ) : null}
              </Badge>
              <TaskKindBadge kind={task.kind} />
            </div>

            {/* The skill objective leads — it is why the day exists. */}
            <div className="guide mt-4 ps-4">
              <p className="overline">الهدف المهاري</p>
              <p className="mt-1 text-[15px] leading-[1.7] font-medium text-fg">
                {task.skill_objective}
              </p>
            </div>
          </div>
        </div>

        {/* -------------------------------------------------------- assignment */}
        <div className="px-5 pt-5">
          <p className="overline">مهمة الوكالة</p>
          <h1 className="display-3 mt-2">{task.assignment}</h1>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Badge tone="neutral" icon={<Clock className="size-3.5" />}>
              {formatMinutes(task.estimated_minutes)}
            </Badge>
            {task.credit_cost > 0 ? <CreditChip amount={task.credit_cost} /> : null}
            {dayTitle ? <Badge tone="neutral">{dayTitle}</Badge> : null}
          </div>
        </div>

        {/* ----------------------------------------------------------- variants */}
        {variants.length > 0 ? (
          <div className="mt-6 px-5">
            <div className="flex items-baseline justify-between gap-3">
              <p className="overline">اختر سيناريو العميل</p>
              {chosenVariant ? (
                <Badge tone="success" dot>
                  اخترت
                </Badge>
              ) : (
                <span className="text-[11px] text-warn-400">مطلوب قبل التسليم</span>
              )}
            </div>

            <div className="mt-3 grid gap-2">
              {variants.map((variant, index) => {
                const selected = chosenVariant === variant.id;
                return (
                  <button
                    key={variant.id}
                    type="button"
                    disabled={locked}
                    onClick={() => onChooseVariant(variant.id)}
                    className={cn(
                      'flex items-center gap-3 rounded-xl px-3.5 py-3 text-start transition-all duration-150',
                      selected
                        ? 'bg-accent-wash ring-1 ring-inset ring-accent/40'
                        : 'bg-raised hairline hover:bg-sunken',
                      locked && 'cursor-default opacity-70',
                    )}
                  >
                    <span
                      className={cn(
                        'grid size-5 shrink-0 place-items-center rounded-full transition-colors',
                        selected
                          ? 'bg-accent text-accent-on'
                          : 'bg-sunken ring-1 ring-inset ring-[var(--hairline)]',
                      )}
                    >
                      {selected ? <Check className="size-3" /> : null}
                    </span>
                    <span className="num text-[10.5px] text-subtle">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span
                      className={cn(
                        'min-w-0 flex-1 text-[13.5px] leading-[1.7]',
                        selected ? 'font-medium text-fg' : 'text-muted',
                      )}
                    >
                      {variant.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <p className="mt-2.5 text-[11.5px] leading-5 text-subtle">
              واحد فقط. الاختيار يُسجَّل مع تسليمك ويظهر للمدير الفني وفي دراسة الحالة — فاختر ما
              تستطيع الدفاع عنه.
            </p>
          </div>
        ) : null}

        {/* -------------------------------------------------------- deliverable */}
        <div className="mt-6 px-5 pb-5">
          <div className="rounded-xl bg-sunken p-4">
            <p className="flex items-center gap-2 text-[12.5px] font-semibold">
              <FileText className="size-4 text-accent-ink" />
              مخرج التسليم
            </p>
            <p className="mt-2 text-[13.5px] leading-[1.8] text-fg/90">{task.deliverable}</p>

            {task.deliverable_spec.accepts ? (
              <p className="mt-3 text-[11.5px] text-subtle">
                الصيغ المقبولة: {task.deliverable_spec.accepts.join(' · ').toUpperCase()}
              </p>
            ) : null}
          </div>

          {task.acceptance_criteria.length > 0 ? (
            <div className="mt-4">
              <p className="flex items-center gap-2 text-[12px] font-semibold text-muted">
                <Target className="size-3.5" />
                ما يُقاس عليه العمل
              </p>
              <ul className="mt-2 space-y-1.5">
                {task.acceptance_criteria.map((criterion) => (
                  <li key={criterion} className="flex gap-2.5 text-[12.5px] leading-[1.75] text-subtle">
                    <span className="mt-2 size-1 shrink-0 rounded-full bg-accent" />
                    {criterion}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </article>
    </motion.div>
  );
}

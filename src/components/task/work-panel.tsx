'use client';

import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button, ButtonLink } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Markdown } from '@/components/ui/markdown';
import { Dropzone } from '@/components/task/dropzone';
import { HintPanel } from '@/components/task/hint-panel';
import { AuditPanel } from '@/components/task/audit-panel';
import { Alert, Check, Send, Target, Users } from '@/components/ui/icons';
import { useToast } from '@/components/ui/toast';
import { useOffline } from '@/components/offline-provider';
import { saveSubmission } from '@/lib/data/repo';
import { formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { CachedTask, LocalSubmission } from '@/lib/offline/db';

/**
 * The doing half of the workspace.
 *
 * Split from the page so its form state can be *initialised* from the loaded
 * submission rather than copied in by an effect — the page mounts this with
 * `key={submission.client_uuid}`, so React resets the editor when the underlying
 * row changes and the lazy `useState` initialisers below are the single source
 * of hydration.
 */
export function WorkPanel({
  task,
  submission,
}: {
  task: CachedTask;
  submission: LocalSubmission;
}) {
  const { toast } = useToast();
  const { online } = useOffline();

  const [notes, setNotes] = useState(() => submission.notes ?? '');
  const [checked, setChecked] = useState<Record<string, boolean>>(
    () => (submission.self_review as Record<string, boolean>) ?? {},
  );
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  const criteria = task.acceptance_criteria ?? [];
  const checkedCount = criteria.filter((_, index) => checked[`c${index}`]).length;
  const files = submission.files ?? [];
  const spec = task.deliverable_spec;
  const requiredCount = spec.count ?? 1;
  const locked = submission.status === 'approved' || submission.status === 'in_review';

  /* A scenario must be chosen before work can be handed in — the art director
     cannot review a deliverable without knowing which brief it answers. */
  const needsVariant = (task.variants?.length ?? 0) > 0 && !submission.variant_choice;

  const canSubmit =
    !locked &&
    !needsVariant &&
    (!task.requires_upload || files.length >= requiredCount) &&
    checkedCount === criteria.length;

  /* Debounced draft autosave. `setSavedAt` runs after an await, never in the
     effect body, so it cannot cascade a render. */
  useEffect(() => {
    if (locked) return;
    if (notes === (submission.notes ?? '') && checked === submission.self_review) return;

    const timer = setTimeout(() => {
      void saveSubmission({
        taskId: task.id,
        status: 'draft',
        notes,
        selfReview: checked,
      }).then(() => setSavedAt(Date.now()));
    }, 900);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notes, checked, locked, task.id]);

  const submit = useCallback(async () => {
    setSubmitting(true);

    await saveSubmission({
      taskId: task.id,
      status: online ? 'submitted' : 'queued',
      notes,
      selfReview: checked,
    });

    setSubmitting(false);
    setConfirmOpen(false);

    toast({
      tone: online ? 'success' : 'offline',
      title: online ? 'تم التسليم' : 'التسليم في قائمة الإرسال',
      body: online
        ? 'عملك في قائمة مراجعة ماجد. التدقيق الآلي يعمل الآن.'
        : 'محفوظ على جهازك ويُرسل تلقائيًا عند عودة الاتصال.',
      duration: 6000,
    });
  }, [task.id, notes, checked, online, toast]);

  return (
    <motion.div
      initial={{ opacity: 0, x: -12 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.3, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
      /*
       * The submit bar is sticky, so it floats over whatever is beneath it.
       * The bottom padding guarantees the last card can always be scrolled
       * clear of the bar rather than being permanently covered.
       */
      className="space-y-4 pb-24 lg:pb-20"
    >
      {/* --------------------------------------------------------------- hint */}
      <Card>
        <CardHeader
          icon={<Target className="size-[18px]" />}
          title="شرح الأداة"
          subtitle="مشمول في سعر التحدي — يُفتح بعد أول محاولة"
        />
        <CardBody>
          <HintPanel taskId={task.id} toolSlug={task.tool_slug} />
        </CardBody>
      </Card>

      {/* ------------------------------------------------------------- upload */}
      {task.requires_upload ? (
        <Card>
          <CardHeader
            icon={<Send className="size-[18px]" />}
            title="ارفع عملك"
            subtitle={online ? 'يُرفع مباشرة إلى الاستوديو' : 'يحتاج اتصالًا — الرفع مباشر'}
          />
          <CardBody>
            <Dropzone taskId={task.id} spec={spec} files={files} disabled={locked} />
          </CardBody>
        </Card>
      ) : null}

      {/* -------------------------------------------------------- self review */}
      <Card>
        <CardHeader
          icon={<Check className="size-[18px]" />}
          title="معايير القبول"
          subtitle={`${checkedCount} من ${criteria.length} مؤكّد`}
          action={
            checkedCount === criteria.length && criteria.length > 0 ? (
              <Badge tone="success">مكتمل</Badge>
            ) : null
          }
        />
        <CardBody>
          <ul className="space-y-2">
            {criteria.map((criterion, index) => {
              const key = `c${index}`;
              const isChecked = Boolean(checked[key]);
              return (
                <li key={key}>
                  <label
                    className={cn(
                      'flex cursor-pointer items-start gap-3 rounded-xl px-3.5 py-3 transition-colors',
                      isChecked
                        ? 'bg-success-500/8 ring-1 ring-inset ring-success-500/22'
                        : 'bg-raised hairline hover:bg-sunken',
                      locked && 'cursor-default opacity-70',
                    )}
                  >
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={isChecked}
                      disabled={locked}
                      onChange={(event) =>
                        setChecked((current) => ({ ...current, [key]: event.target.checked }))
                      }
                    />
                    <span
                      className={cn(
                        'mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-md transition-colors',
                        isChecked
                          ? 'bg-success-500 text-white'
                          : 'bg-sunken ring-1 ring-inset ring-[var(--hairline)]',
                      )}
                    >
                      {isChecked ? <Check className="size-3" /> : null}
                    </span>
                    <span
                      className={cn('text-[13px] leading-6', isChecked ? 'text-fg' : 'text-muted')}
                    >
                      {criterion}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>

          <div className="mt-4">
            <label htmlFor="notes" className="text-[12.5px] font-medium text-muted">
              ملاحظاتك للمديرة الفنية
            </label>
            <textarea
              id="notes"
              rows={4}
              value={notes}
              disabled={locked}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="القرار الذي تشك فيه، والسؤال الذي تريد جوابه في جلسة النقد."
              className="mt-2 w-full resize-y rounded-xl bg-raised px-4 py-3 text-[13.5px] leading-6 text-fg outline-none hairline transition-colors placeholder:text-subtle focus:ring-2 focus:ring-accent/42 disabled:opacity-60"
            />
            <p className="mt-1.5 h-4 text-[11px] text-subtle">
              {savedAt ? `حُفظت المسوّدة ${formatRelative(new Date(savedAt))}` : ''}
            </p>
          </div>
        </CardBody>
      </Card>

      {/* -------------------------------------------------------------- audit */}
      <Card>
        <CardBody className="pt-5">
          <AuditPanel status={submission.audit_status} audit={submission.audit} />
        </CardBody>
      </Card>

      {/* ---------------------------------------------------- reviewer notes */}
      {submission.reviewer_notes ? (
        <Card>
          <CardHeader
            icon={<Users className="size-[18px]" />}
            title="ملاحظات المديرة الفنية"
            subtitle={submission.reviewed_at ? formatRelative(submission.reviewed_at) : undefined}
            action={
              submission.score != null ? (
                <Badge tone="success">
                  <span className="num">{submission.score}</span>/100
                </Badge>
              ) : null
            }
          />
          <CardBody>
            <Markdown source={submission.reviewer_notes} />
          </CardBody>
        </Card>
      ) : null}

      {/* --------------------------------------------------------- submit bar */}
      <div className="glass sticky bottom-20 z-30 rounded-2xl p-4 shadow-lifted lg:bottom-4">
        {locked ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-[13px] text-success-400">
              <Check className="size-4" />
              {submission.status === 'approved'
                ? 'هذا التسليم مقبول ومغلق.'
                : 'التسليم تحت المراجعة — لا يمكن تعديله الآن.'}
            </p>
            <ButtonLink href="/portfolio" size="sm" variant="secondary">
              أضفه إلى ملف الأعمال
            </ButtonLink>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[13px] font-medium">
                  {canSubmit ? 'جاهز للتسليم' : 'أكمل المتطلبات أولًا'}
                </p>
                <p className="mt-0.5 text-[11.5px] text-subtle">
                  {task.requires_upload
                    ? `${files.length}/${requiredCount} ملف · ${checkedCount}/${criteria.length} معيار`
                    : `${checkedCount}/${criteria.length} معيار`}
                </p>
              </div>
              <Button
                size="md"
                disabled={!canSubmit}
                loading={submitting}
                icon={<Send className="size-4" />}
                onClick={() => setConfirmOpen(true)}
              >
                {online ? 'سلّم العمل' : 'أضف إلى قائمة الإرسال'}
              </Button>
            </div>

            {!canSubmit ? (
              <p className="mt-2.5 flex items-start gap-2 text-[11.5px] leading-5 text-warn-400">
                <Alert className="mt-px size-3.5 shrink-0" />
                {needsVariant ? 'اختر سيناريو العميل من البريف. ' : ''}
                {task.requires_upload && files.length < requiredCount
                  ? `ينقص ${requiredCount - files.length} ملف. `
                  : ''}
                {checkedCount < criteria.length
                  ? `أكّد ${criteria.length - checkedCount} معيارًا متبقيًا — هذا توقيعك على العمل.`
                  : ''}
              </p>
            ) : null}
          </>
        )}
      </div>

      {/* ------------------------------------------------------------ confirm */}
      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="تسليم العمل"
        description={task.title}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmOpen(false)}>
              رجوع
            </Button>
            <Button loading={submitting} onClick={() => void submit()} data-autofocus>
              أكّد التسليم
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="rounded-xl bg-sunken px-4 py-3">
            <p className="text-[12.5px] leading-[1.75] text-muted">
              بعد التسليم يدخل عملك قائمة مراجعة ماجد أحمد، ولا يمكن تعديله حتى يطلب هو ذلك.
            </p>
          </div>
          {/*
            What the learner gets for finishing. Not credits — those were spent
            getting in here. Saying it plainly is better than leaving a gap where
            a reward used to be.
          */}
          <div className="rounded-xl bg-accent-wash px-4 py-3 ring-1 ring-inset ring-accent/22">
            <p className="text-[12.5px] font-medium text-accent-ink">ماذا تكسب</p>
            <p className="mt-1 text-[12px] leading-[1.75] text-muted">
              تقييمًا من ١٠٠ ونقدًا مكتوبًا باسمه، ويومًا مُعتمدًا في سجلك، وعملًا يصلح لدراسة حالة
              تُعرض. لا كريدت — الكريدت ثمن الدخول، والاجتياز هو المكسب.
            </p>
          </div>
          {!online ? (
            <p className="rounded-xl bg-warn-500/10 px-3.5 py-3 text-[12px] leading-5 text-warn-400 ring-1 ring-inset ring-warn-500/25">
              أنت غير متصل. سيُسجَّل التسليم على جهازك ويُرسل عند عودة الشبكة — تأكّد أن ملفاتك رُفعت
              قبل ذلك.
            </p>
          ) : null}
        </div>
      </Modal>
    </motion.div>
  );
}

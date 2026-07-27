'use client';

import { useCallback, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/card';
import { SkeletonCard } from '@/components/ui/skeleton';
import { Check, Clock, FileText, Layers, Target, X } from '@/components/ui/icons';
import { useToast } from '@/components/ui/toast';
import { useRepo } from '@/hooks/use-repo';
import { getReviewQueue, gradeSubmission, type ReviewItem } from '@/lib/data/admin';
import { formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * Review queue.
 *
 * Built around one decision at a time rather than a table: the director reads a
 * submission, sets a score, writes the note, and either approves or sends it
 * back. A table would let work be skimmed; this makes each verdict deliberate.
 *
 * Oldest-first by default — the longest wait is the one costing a learner their
 * streak.
 */

const SCORE_PRESETS = [
  { value: 95, label: 'مرجعي' },
  { value: 85, label: 'قوي' },
  { value: 72, label: 'مقبول' },
  { value: 58, label: 'يحتاج تعديلًا' },
  { value: 40, label: 'ناقص' },
];

function ReviewForm({ item, onDone }: { item: ReviewItem; onDone: () => void }) {
  const { toast } = useToast();
  const [score, setScore] = useState<number>(item.auditScore ?? 78);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState<'approved' | 'revise' | null>(null);

  const submit = useCallback(
    async (decision: 'approved' | 'revise') => {
      if (notes.trim().length < 12) {
        toast({
          tone: 'error',
          title: 'الملاحظة قصيرة جدًا',
          body: 'المتدرب يحتاج سببًا قابلًا للتنفيذ، لا حكمًا. اكتب سطرين على الأقل.',
        });
        return;
      }

      setBusy(decision);
      const result = await gradeSubmission({
        submissionId: item.submissionId,
        score,
        notes: notes.trim(),
        decision,
      });
      setBusy(null);

      if (!result.ok) {
        toast({ tone: 'error', title: 'تعذّر حفظ المراجعة', body: result.error });
        return;
      }

      toast({
        tone: decision === 'approved' ? 'success' : 'info',
        title: decision === 'approved' ? 'قُبل العمل' : 'أُعيد للتعديل',
        body: `${item.learnerName} · اليوم ${item.dayNumber}`,
      });
      onDone();
    },
    [item, score, notes, toast, onDone],
  );

  return (
    <div className="mt-5 rounded-xl bg-sunken p-4">
      {/* ---------------------------------------------------------- the score */}
      <p className="overline">التقييم</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {SCORE_PRESETS.map((preset) => (
          <button
            key={preset.value}
            type="button"
            onClick={() => setScore(preset.value)}
            className={cn(
              'flex items-baseline gap-2 rounded-lg px-3 py-2 text-[12.5px] transition-colors',
              score === preset.value
                ? 'bg-accent text-accent-on font-medium'
                : 'bg-raised text-muted hairline hover:text-fg',
            )}
          >
            <span className="num text-[13px] font-semibold">{preset.value}</span>
            {preset.label}
          </button>
        ))}
      </div>

      <div className="mt-3 flex items-center gap-3">
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={score}
          onChange={(event) => setScore(Number(event.target.value))}
          className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-raised accent-[var(--accent)]"
          aria-label="التقييم"
        />
        <span className="num w-12 text-end text-[15px] font-semibold">{score}</span>
      </div>

      {/* ---------------------------------------------------------- the note */}
      <div className="mt-4">
        <label htmlFor={`notes-${item.submissionId}`} className="overline">
          ملاحظتك للمتدرب
        </label>
        <textarea
          id={`notes-${item.submissionId}`}
          rows={4}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="صف الأثر لا الذوق: ماذا يحدث بسبب هذا القرار، وما البديل تحديدًا."
          className="mt-2 w-full resize-y rounded-xl bg-raised px-3.5 py-3 text-[13.5px] leading-[1.8] outline-none hairline placeholder:text-subtle focus:ring-2 focus:ring-accent/40"
        />
        <p className="mt-1.5 text-[11px] text-subtle">
          ستظهر في مساحة عمل المتدرب وفي دراسة الحالة إن اختار عرضها.
        </p>
      </div>

      <div className="mt-4 flex flex-wrap gap-2.5">
        <Button
          size="md"
          loading={busy === 'approved'}
          disabled={busy !== null}
          icon={<Check className="size-4" />}
          onClick={() => void submit('approved')}
        >
          اقبل العمل
        </Button>
        <Button
          size="md"
          variant="secondary"
          loading={busy === 'revise'}
          disabled={busy !== null}
          icon={<X className="size-4" />}
          onClick={() => void submit('revise')}
        >
          أعده للتعديل
        </Button>
      </div>
    </div>
  );
}

export default function AdminReviewPage() {
  const { data: queue, loading, reload } = useRepo(() => getReviewQueue(), []);
  const [openId, setOpenId] = useState<string | null>(null);
  const [trackFilter, setTrackFilter] = useState<string>('all');

  const items = useMemo(() => {
    const all = queue ?? [];
    const filtered = trackFilter === 'all' ? all : all.filter((i) => i.track === trackFilter);
    // Oldest first: the longest wait is the one costing a learner their streak.
    return [...filtered].sort((a, b) => b.waitingDays - a.waitingDays);
  }, [queue, trackFilter]);

  const tracks = useMemo(() => {
    const set = new Map<string, string>();
    for (const item of queue ?? []) set.set(item.track, item.trackTitle);
    return [...set.entries()];
  }, [queue]);

  if (loading) {
    return (
      <div className="space-y-4">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <header>
        <p className="overline">قائمة المراجعة</p>
        <h1 className="display-2 mt-2">
          <span className="num">{items.length}</span> تسليم ينتظر حكمك
        </h1>
        <p className="measure mt-3 text-[14.5px] leading-[1.85] text-muted">
          الأقدم أولًا. كل يوم تأخير يكسر سلسلة متدرب — والسلسلة هي ما يجعله يعود غدًا.
        </p>
      </header>

      {tracks.length > 1 ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTrackFilter('all')}
            className={cn(
              'rounded-lg px-3 py-1.5 text-[12.5px] transition-colors',
              trackFilter === 'all'
                ? 'bg-fg text-canvas font-medium'
                : 'bg-raised text-muted hairline hover:text-fg',
            )}
          >
            الكل
          </button>
          {tracks.map(([slug, title]) => (
            <button
              key={slug}
              type="button"
              onClick={() => setTrackFilter(slug)}
              className={cn(
                'rounded-lg px-3 py-1.5 text-[12.5px] transition-colors',
                trackFilter === slug
                  ? 'bg-fg text-canvas font-medium'
                  : 'bg-raised text-muted hairline hover:text-fg',
              )}
            >
              {title}
            </button>
          ))}
        </div>
      ) : null}

      {items.length === 0 ? (
        <EmptyState
          icon={<Check className="size-6" />}
          title="لا يوجد ما يُراجَع"
          body="القائمة فارغة. هذا يعني إما أن الدفعة لحقت بك، أو أنه لم يُسلَّم شيء بعد."
        />
      ) : (
        <ul className="space-y-3">
          {items.map((item) => {
            const open = openId === item.submissionId;
            return (
              <li key={item.submissionId}>
                <motion.article layout className="panel overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenId(open ? null : item.submissionId)}
                    className="flex w-full flex-wrap items-start gap-4 p-5 text-start transition-colors hover:bg-raised/50"
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-raised text-[14px] font-semibold text-muted">
                      {item.learnerInitial}
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-[14px] font-medium">{item.learnerName}</span>
                        <Badge tone="neutral" icon={<Layers className="size-3" />}>
                          {item.trackTitle} · اليوم <span className="num">{item.dayNumber}</span>
                        </Badge>
                        {item.waitingDays >= 2 ? (
                          <Badge tone="danger" dot>
                            انتظر <span className="num">{item.waitingDays}</span> يوم
                          </Badge>
                        ) : null}
                      </span>

                      <span className="mt-1.5 block text-[13.5px] leading-[1.7] text-fg/90">
                        {item.taskTitle}
                      </span>

                      <span className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-subtle">
                        {item.variantLabel ? (
                          <span className="flex items-center gap-1.5">
                            <Target className="size-3.5" />
                            {item.variantLabel}
                          </span>
                        ) : null}
                        <span className="flex items-center gap-1.5">
                          <FileText className="size-3.5" />
                          <span className="num">{item.fileCount}</span> ملف
                        </span>
                        {item.submittedAt ? (
                          <span className="flex items-center gap-1.5">
                            <Clock className="size-3.5" />
                            {formatRelative(item.submittedAt)}
                          </span>
                        ) : null}
                      </span>
                    </span>

                    <span className="flex shrink-0 items-center gap-2.5">
                      {item.auditScore != null ? (
                        <span className="text-end">
                          <span className="block text-[10px] text-subtle">تدقيق آلي</span>
                          <span className="num text-[15px] font-semibold">{item.auditScore}</span>
                        </span>
                      ) : null}
                      <Badge tone={open ? 'accent' : 'neutral'}>{open ? 'مفتوح' : 'راجع'}</Badge>
                    </span>
                  </button>

                  {open ? (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      className="overflow-hidden"
                    >
                      <div className="hairline-t px-5 pb-5">
                        <div className="mt-4 grid gap-4 sm:grid-cols-2">
                          <div className="guide ps-4">
                            <p className="overline">الهدف المهاري</p>
                            <p className="mt-1 text-[13px] leading-[1.75] text-muted">
                              {item.objective}
                            </p>
                          </div>
                          <div className="guide ps-4">
                            <p className="overline">المخرَج المطلوب</p>
                            <p className="mt-1 text-[13px] leading-[1.75] text-muted">
                              {item.deliverable}
                            </p>
                          </div>
                        </div>

                        {item.notes ? (
                          <div className="mt-4 rounded-xl bg-sunken px-4 py-3.5">
                            <p className="overline">ملاحظة المتدرب</p>
                            <p className="mt-1.5 text-[13px] leading-[1.8] whitespace-pre-line text-fg/90">
                              {item.notes}
                            </p>
                          </div>
                        ) : null}

                        {item.fileCount === 0 ? (
                          <p className="mt-4 rounded-xl bg-warn-500/10 px-3.5 py-3 text-[12px] leading-5 text-warn-400 ring-1 ring-inset ring-warn-500/25">
                            لا ملفات مرفقة مع هذا التسليم. تحقّق قبل إصدار الحكم.
                          </p>
                        ) : null}

                        <ReviewForm
                          item={item}
                          onDone={() => {
                            setOpenId(null);
                            reload();
                          }}
                        />
                      </div>
                    </motion.div>
                  ) : null}
                </motion.article>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

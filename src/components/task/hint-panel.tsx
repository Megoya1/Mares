'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Alert, Check, Clock, Lock, Play, Unlock, Video } from '@/components/ui/icons';
import { useToast } from '@/components/ui/toast';
import { useRepo } from '@/hooks/use-repo';
import { getHintState, revealHint } from '@/lib/data/repo';
import { HINT_CHAPTERS, TOOL_LABELS } from '@/lib/data/hints';
import { formatClock } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * The tutorial.
 *
 * It used to cost credits of its own. It doesn't any more — it ships with the
 * challenge, because charging twice for one day's material is the kind of thing
 * a learner notices and resents, and it made the pricing impossible to explain
 * in one sentence.
 *
 * What is left is a lock with a different purpose. It opens once the learner has
 * actually tried: a file, or a real note. Watching the answer before reading the
 * brief is the fastest way to finish fourteen days having learned nothing, and
 * the order — attempt, then explanation — is most of what makes the sprint work.
 *
 * The gate can still be forced, because refusing outright would just send them
 * to YouTube for a worse version. Forcing it is recorded instead, so the art
 * director's critique can be about the right thing.
 */
export function HintPanel({ taskId, toolSlug }: { taskId: string; toolSlug: string | null }) {
  const { toast } = useToast();
  const { data: hint, reload } = useRepo(() => getHintState(taskId), [taskId]);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [playing, setPlaying] = useState(false);

  const chapters = toolSlug ? (HINT_CHAPTERS[toolSlug] ?? []) : [];
  const toolLabel = toolSlug ? (TOOL_LABELS[toolSlug] ?? 'الأداة') : 'الأداة';
  const duration = hint?.media?.duration_seconds ?? 180;

  const doReveal = async () => {
    setBusy(true);
    const result = await revealHint(taskId);
    setBusy(false);
    setConfirming(false);

    if (!result.ok) {
      toast({ tone: 'error', title: 'تعذّر فتح الشرح', body: result.reason ?? 'حاول مرة أخرى.' });
      return;
    }

    reload();
  };

  if (!hint) {
    return <div className="h-40 shimmer rounded-2xl bg-sunken" />;
  }

  /* --------------------------------------------------- challenge not bought */
  if (!hint.purchased) {
    return (
      <div className="rounded-2xl bg-sunken p-5 hairline">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-raised text-subtle">
            <Lock className="size-[17px]" />
          </span>
          <div>
            <p className="text-[13.5px] font-semibold">الشرح يأتي مع التحدي</p>
            <p className="measure mt-1 text-[12px] leading-[1.7] text-subtle">
              افتح التحدي ويصبح الشرح متاحًا معه — لا رسوم إضافية على الشرح.
            </p>
          </div>
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------- not revealed yet */
  if (!hint.revealed) {
    return (
      <>
        <div className="relative overflow-hidden rounded-2xl bg-sunken hairline">
          {/* Blurred stand-in for the tutorial frame. */}
          <div aria-hidden className="locked-blur dot-bg h-40 bg-raised">
            <div className="flex h-full flex-col justify-center gap-2.5 px-6">
              <div className="h-3 w-1/3 rounded-full bg-accent/40" />
              <div className="h-6 w-3/4 rounded-md bg-fg/15" />
              <div className="h-3 w-2/3 rounded-full bg-fg/10" />
              <div className="mt-2 h-9 w-40 rounded-lg bg-accent-wash" />
            </div>
          </div>

          <div className="absolute inset-0 grid place-items-center bg-canvas/45 backdrop-blur-[2px]">
            <div className="px-6 text-center">
              <span className="mx-auto grid size-11 place-items-center rounded-2xl bg-canvas/80 text-fg ring-1 ring-inset ring-[var(--hairline)]">
                {hint.attempted ? <Play className="size-[19px] ps-0.5" /> : <Lock className="size-[19px]" />}
              </span>
              <p className="mt-3 text-[13.5px] font-semibold text-fg">{hint.title}</p>
              <p className="mt-1 text-[11.5px] text-subtle">
                <span className="num">{formatClock(duration)}</span> · {toolLabel}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[12px] leading-5 text-subtle">
            {hint.attempted
              ? 'جاهز. الشرح مدفوع مع التحدي — شاهده متى شئت.'
              : 'جرّب أولًا: ارفع ملفًا أو اكتب سطرين، ثم يُفتح الشرح.'}
          </p>
          <Button
            size="sm"
            variant={hint.attempted ? 'primary' : 'secondary'}
            icon={<Unlock className="size-4" />}
            onClick={() => (hint.attempted ? void doReveal() : setConfirming(true))}
            loading={busy && hint.attempted}
          >
            {hint.attempted ? 'شاهد الشرح' : 'أرني الشرح الآن'}
          </Button>
        </div>

        <Modal
          open={confirming}
          onClose={() => setConfirming(false)}
          title="قبل أن تشاهد"
          description="الشرح مجاني — لكن ترتيبه يهم."
          size="sm"
          footer={
            <>
              <Button variant="ghost" onClick={() => setConfirming(false)}>
                سأحاول أولًا
              </Button>
              <Button variant="secondary" loading={busy} onClick={() => void doReveal()} data-autofocus>
                افتح الشرح
              </Button>
            </>
          }
        >
          <div className="space-y-3.5">
            <p className="text-[13px] leading-[1.85] text-muted">
              أنت تدفع مقابل التحدي لا مقابل الشرح، فلن يُخصم منك شيء. لكن من يشاهد الحل قبل أن
              يحاول يخرج من الأربعة عشر يومًا بمهارة أقل — ومحاولتك الأولى، حتى الفاشلة، هي ما
              يجعل الشرح مفهومًا.
            </p>

            <div className="flex items-start gap-2.5 rounded-xl bg-warn-500/8 px-3.5 py-3 ring-1 ring-inset ring-warn-500/20">
              <Alert className="mt-0.5 size-4 shrink-0 text-warn-400" />
              <p className="text-[12px] leading-[1.7] text-warn-400">
                سيظهر لماجد أنك فتحت الشرح قبل المحاولة. ليس عقابًا — نقده سيتغيّر بناءً عليه.
              </p>
            </div>

            {chapters.length > 0 ? (
              <div>
                <p className="text-[12px] font-medium text-muted">ما ستشاهده</p>
                <ul className="mt-2 space-y-1.5">
                  {chapters.map((chapter) => (
                    <li
                      key={chapter.label}
                      className="flex items-center gap-2.5 text-[12.5px] text-subtle"
                    >
                      <span className="num shrink-0 rounded bg-raised px-1.5 py-0.5 text-[10.5px]">
                        {formatClock(chapter.at)}
                      </span>
                      <span className="truncate text-muted">{chapter.label}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </Modal>
      </>
    );
  }

  /* ---------------------------------------------------------------- opened */
  const hasMedia = Boolean(hint.media?.url);

  return (
    <div>
      <div className="relative overflow-hidden rounded-2xl bg-sunken hairline">
        <AnimatePresence mode="wait">
          {playing && hasMedia ? (
            <motion.video
              key="player"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              controls
              autoPlay
              playsInline
              className="aspect-video w-full bg-black"
              poster={hint.media?.poster}
              src={hint.media?.url}
            >
              {hint.media?.captions_url ? (
                <track kind="captions" srcLang="ar" src={hint.media.captions_url} default />
              ) : null}
            </motion.video>
          ) : (
            <motion.div
              key="cover"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="dot-bg relative grid aspect-video place-items-center bg-raised"
            >
              <div className="px-6 text-center">
                <button
                  type="button"
                  disabled={!hasMedia}
                  onClick={() => setPlaying(true)}
                  className={cn(
                    'mx-auto grid size-14 place-items-center rounded-full transition-transform',
                    hasMedia
                      ? 'bg-accent text-accent-on glow-accent hover:scale-105'
                      : 'bg-raised text-subtle ring-1 ring-inset ring-[var(--hairline)]',
                  )}
                  aria-label="تشغيل الشرح"
                >
                  {hasMedia ? (
                    <Play className="size-6 ps-0.5" />
                  ) : (
                    <Video className="size-[22px]" />
                  )}
                </button>
                <p className="mt-3.5 text-[13.5px] font-semibold text-fg">{hint.title}</p>
                <p className="num mt-1 text-[11.5px] text-subtle">{formatClock(duration)}</p>
                {!hasMedia ? (
                  <p className="mx-auto mt-3 max-w-xs text-[11.5px] leading-5 text-subtle">
                    ملف الفيديو غير مرفوع في هذه البيئة. الفصول أدناه هي محتوى الشرح نفسه.
                  </p>
                ) : null}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <span className="absolute top-3 start-3">
          <Badge tone="success" icon={<Unlock className="size-3" />}>
            مفتوح
          </Badge>
        </span>
      </div>

      {chapters.length > 0 ? (
        <ol className="mt-3 space-y-1.5">
          {chapters.map((chapter) => (
            <li key={chapter.label}>
              <div className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-[12.5px]">
                <span className="num shrink-0 rounded bg-raised px-1.5 py-0.5 text-[10.5px] text-muted">
                  {formatClock(chapter.at)}
                </span>
                <span className="min-w-0 flex-1 truncate text-muted">{chapter.label}</span>
                <Clock className="size-3.5 shrink-0 text-subtle" />
              </div>
            </li>
          ))}
        </ol>
      ) : null}

      <p
        className={cn(
          'mt-3 flex items-center gap-1.5 text-[11.5px]',
          hint.revealedBeforeAttempt ? 'text-warn-400' : 'text-subtle',
        )}
      >
        {hint.revealedBeforeAttempt ? (
          <>
            <Alert className="size-3.5" />
            فُتح قبل المحاولة — سيراه ماجد مع تسليمك.
          </>
        ) : (
          <>
            <Check className="size-3.5 text-success-400" />
            مشمول في سعر التحدي. راجعه كما تشاء.
          </>
        )}
      </p>
    </div>
  );
}

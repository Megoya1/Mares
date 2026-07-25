'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Badge, CreditChip } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Clock, Lock, Play, Sparkle, Unlock, Video } from '@/components/ui/icons';
import { useToast } from '@/components/ui/toast';
import { useRepo } from '@/hooks/use-repo';
import { getCredits, getHintState, unlockHint } from '@/lib/data/repo';
import { HINT_CHAPTERS, TOOL_LABELS } from '@/lib/data/content';
import { formatClock } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * The Hint.
 *
 * A three-minute tool tutorial, priced in credits and locked until the learner
 * asks for it. That ordering is the pedagogy: struggle first, then the shortcut,
 * and the small cost makes reaching for it a deliberate choice rather than the
 * default. Once paid, it stays available offline — a hint you cannot open on the
 * bus is not a hint.
 */
export function HintPanel({ taskId, toolSlug }: { taskId: string; toolSlug: string | null }) {
  const { toast } = useToast();
  const { data: hint, reload } = useRepo(() => getHintState(taskId), [taskId]);
  const { data: credits } = useRepo(() => getCredits(), []);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [playing, setPlaying] = useState(false);

  const chapters = toolSlug ? (HINT_CHAPTERS[toolSlug] ?? []) : [];
  const toolLabel = toolSlug ? (TOOL_LABELS[toolSlug] ?? 'الأداة') : 'الأداة';
  const duration = hint?.media?.duration_seconds ?? 180;

  const confirm = async () => {
    setBusy(true);
    const result = await unlockHint(taskId);
    setBusy(false);
    setConfirming(false);

    if (!result.ok) {
      toast({
        tone: 'error',
        title: 'تعذّر فتح الشرح',
        body: result.reason ?? 'حاول مرة أخرى.',
      });
      return;
    }

    reload();
    toast({
      tone: 'credit',
      title: 'فُتح الشرح',
      body: `خُصم ${hint?.cost ?? 0} كريدت. الشرح متاح الآن حتى بدون إنترنت.`,
    });
  };

  if (!hint) {
    return <div className="h-40 shimmer rounded-2xl bg-sunken" />;
  }

  /* ------------------------------------------------------------- locked --- */
  if (!hint.unlocked) {
    return (
      <>
        <div className="relative overflow-hidden rounded-2xl bg-sunken hairline">
          {/* Blurred stand-in for the tutorial frame. */}
          <div aria-hidden className="locked-blur dot-bg h-40 bg-raised">
            <div className="flex h-full flex-col justify-center gap-2.5 px-6">
              <div className="h-3 w-1/3 rounded-full bg-brand-500/40" />
              <div className="h-6 w-3/4 rounded-md bg-fg/15" />
              <div className="h-3 w-2/3 rounded-full bg-fg/10" />
              <div className="mt-2 h-9 w-40 rounded-lg bg-brand-500/50" />
            </div>
          </div>

          <div className="absolute inset-0 grid place-items-center bg-canvas/45 backdrop-blur-[2px]">
            <div className="px-6 text-center">
              <span className="mx-auto grid size-11 place-items-center rounded-2xl bg-canvas/80 text-fg ring-1 ring-inset ring-[var(--hairline)]">
                <Lock className="size-[19px]" />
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
            جرّب بنفسك أولًا. الشرح موجود عند الحاجة، لا قبلها.
          </p>
          <Button
            size="sm"
            variant={hint.affordable ? 'credit' : 'secondary'}
            icon={<Unlock className="size-4" />}
            disabled={!hint.affordable}
            onClick={() => setConfirming(true)}
          >
            {hint.cost > 0 ? `افتح الشرح · ${hint.cost} كريدت` : 'افتح الشرح'}
          </Button>
        </div>

        {!hint.affordable ? (
          <p className="mt-2 text-[11.5px] text-warn-400">
            {`رصيدك ${credits?.balance ?? 0} كريدت — تحتاج ${hint.cost}. سلّم مهمة لتكسب المزيد.`}
          </p>
        ) : null}

        <Modal
          open={confirming}
          onClose={() => setConfirming(false)}
          title="فتح شرح الأداة"
          description={hint.title}
          size="sm"
          footer={
            <>
              <Button variant="ghost" onClick={() => setConfirming(false)}>
                لاحقًا
              </Button>
              <Button variant="credit" loading={busy} onClick={() => void confirm()} data-autofocus>
                {`اخصم ${hint.cost} كريدت`}
              </Button>
            </>
          }
        >
          <div className="space-y-3.5">
            <div className="flex items-center justify-between rounded-xl bg-sunken px-4 py-3">
              <span className="text-[12.5px] text-muted">رصيدك الحالي</span>
              <CreditChip amount={credits?.balance ?? 0} />
            </div>
            <div className="flex items-center justify-between rounded-xl bg-sunken px-4 py-3">
              <span className="text-[12.5px] text-muted">بعد الخصم</span>
              <CreditChip amount={(credits?.balance ?? 0) - hint.cost} />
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

            <p className="text-[11.5px] leading-5 text-subtle">
              الخصم لمرة واحدة. بعد الفتح يبقى الشرح متاحًا لك دائمًا، وبدون إنترنت.
            </p>
          </div>
        </Modal>
      </>
    );
  }

  /* ----------------------------------------------------------- unlocked --- */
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
                      ? 'bg-brand-500 text-white glow-brand hover:scale-105'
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

      <p className="mt-3 flex items-center gap-1.5 text-[11.5px] text-subtle">
        <Sparkle className="size-3.5 text-success-400" />
        محفوظ على جهازك — يعمل بدون إنترنت.
      </p>
    </div>
  );
}

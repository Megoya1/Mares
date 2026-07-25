'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CountdownRing } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Bolt, CheckCircle, Clock, Sparkle, Target, X } from '@/components/ui/icons';
import { completeDayOne } from '@/lib/data/repo';
import { formatSeconds } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { DayOneResult, MicroTaskPayload, MockLayer } from '@/types/database';

/**
 * The Day 1 Shock.
 *
 * A 60-second visual-audit task shown the instant onboarding completes — before
 * any tour, video or curriculum. The point is activation: the learner does real
 * designer work in their first minute and gets an authoritative verdict.
 *
 * Correctness is decided by the server (`complete_day_one`) against a column the
 * client cannot read, so the answer key is not in this bundle. Offline, the
 * repository grades against the bundled fallback key instead.
 */

/* -------------------------------------------------------------------------- */
/* Mock renderer                                                              */
/* -------------------------------------------------------------------------- */

function Layer({
  layer,
  state,
  onSelect,
}: {
  layer: MockLayer;
  state: 'idle' | 'hover' | 'chosen' | 'answer' | 'wrong';
  onSelect: () => void;
}) {
  const shared =
    'absolute flex items-center transition-[box-shadow,transform,background-color] duration-200';

  const ring =
    state === 'answer'
      ? 'ring-2 ring-success-400 ring-offset-2 ring-offset-[var(--surface-sunken)]'
      : state === 'wrong'
        ? 'ring-2 ring-danger-400 ring-offset-2 ring-offset-[var(--surface-sunken)]'
        : state === 'chosen'
          ? 'ring-2 ring-brand-400 ring-offset-2 ring-offset-[var(--surface-sunken)]'
          : state === 'hover'
            ? 'ring-2 ring-brand-400/50'
            : '';

  const body = () => {
    switch (layer.type) {
      case 'pill':
        return (
          <span className="w-full rounded-full bg-brand-500/22 px-3 py-1.5 text-[11px] font-medium text-brand-300">
            {layer.text}
          </span>
        );
      case 'heading':
        return (
          <span className="w-full text-[19px] leading-[1.4] font-bold text-fg">{layer.text}</span>
        );
      case 'body':
        return (
          <span className="w-full text-[12.5px] leading-[1.75] text-muted">{layer.text}</span>
        );
      case 'card':
        return (
          <span className="w-full rounded-xl bg-raised px-3 py-3 text-[12px] font-medium text-fg hairline">
            {layer.text}
          </span>
        );
      case 'button':
        return (
          <span className="w-full rounded-xl bg-brand-500 px-3 py-3 text-center text-[13px] font-semibold text-white">
            {layer.text}
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-label={layer.text}
      className={cn(shared, ring, 'cursor-pointer rounded-xl text-start')}
      style={{
        /*
         * Logical positioning: `insetInlineStart` resolves to `right` under
         * dir="rtl", so the same percentages describe the mock correctly
         * without a mirrored copy of the data.
         */
        insetInlineStart: `${layer.start}%`,
        top: `${layer.top}%`,
        width: `${layer.width}%`,
      }}
    >
      {body()}
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* Main                                                                      */
/* -------------------------------------------------------------------------- */

export function DayOneShock({
  taskId,
  payload,
  onDone,
}: {
  taskId: string;
  payload: MicroTaskPayload;
  onDone: (result: DayOneResult) => void;
}) {
  const limit = payload.time_limit_seconds || 60;
  const [remaining, setRemaining] = useState(limit);
  const [hovered, setHovered] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [result, setResult] = useState<DayOneResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // Set in the countdown effect; reading the clock during render is impure.
  const startedAt = useRef<number>(0);
  const settled = useRef(false);

  const submit = useCallback(
    async (answer: string) => {
      if (settled.current) return;
      settled.current = true;
      setChosen(answer);
      setSubmitting(true);

      const elapsed = Date.now() - startedAt.current;
      const outcome = await completeDayOne(taskId, answer, elapsed);
      setResult(outcome);
      setSubmitting(false);
    },
    [taskId],
  );

  /* Countdown. Running out counts as an attempt — the studio has deadlines. */
  useEffect(() => {
    startedAt.current = Date.now();
    const timer = setInterval(() => {
      const elapsed = (Date.now() - startedAt.current) / 1000;
      const left = Math.max(0, limit - elapsed);
      setRemaining(left);
      if (left <= 0) {
        clearInterval(timer);
        void submit('__timeout__');
      }
    }, 100);

    return () => clearInterval(timer);
  }, [limit, submit]);

  /* Keyboard: 1..4 pick an option. Faster than aiming with a cursor. */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (settled.current) return;
      const index = Number.parseInt(event.key, 10) - 1;
      const option = payload.options[index];
      if (option) {
        event.preventDefault();
        void submit(option.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [payload.options, submit]);

  const correctId = useMemo(() => {
    if (!result) return null;
    // A correct answer identifies itself; a wrong one does not reveal the key,
    // so the explanation carries the teaching instead.
    return result.correct ? chosen : null;
  }, [result, chosen]);

  const layerState = (layer: MockLayer): 'idle' | 'hover' | 'chosen' | 'answer' | 'wrong' => {
    if (result) {
      if (correctId === layer.id) return 'answer';
      if (chosen === layer.id && !result.correct) return 'wrong';
      return 'idle';
    }
    if (chosen === layer.id) return 'chosen';
    if (hovered === layer.id) return 'hover';
    return 'idle';
  };

  const timedOut = chosen === '__timeout__';

  return (
    <div className="w-full">
      {/* ------------------------------------------------------------- header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Badge tone="credit" icon={<Bolt className="size-3.5" />}>
            مهمة اليوم الأول
          </Badge>
          <h1 className="mt-3 text-[clamp(1.35rem,3.4vw,1.9rem)] leading-tight font-bold tracking-tight">
            {payload.prompt}
          </h1>
          <p className="mt-2 flex items-center gap-1.5 text-[13px] text-muted">
            <Clock className="size-4" />
            اضغط على العنصر مباشرة، أو استخدم الأرقام ١–٤
          </p>
        </div>

        <CountdownRing remaining={remaining} total={limit} size={72} />
      </div>

      {/* -------------------------------------------------------------- canvas */}
      <div className="mt-7 grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="panel overflow-hidden p-4">
          <div className="mb-3 flex items-center justify-between px-1">
            <span className="text-[11.5px] text-subtle">{payload.mock.title}</span>
            <span className="num text-[10.5px] text-subtle">390 × 844</span>
          </div>

          {/*
            Fixed aspect ratio keeps the misalignment geometrically identical
            across screen sizes — a responsive re-flow would destroy the puzzle.
          */}
          <div
            className="dot-bg relative mx-auto w-full max-w-[360px] overflow-hidden rounded-2xl bg-sunken hairline"
            style={{ aspectRatio: '390 / 560' }}
            onMouseLeave={() => setHovered(null)}
          >
            {/*
              Device chrome. Decorative and non-interactive: it grounds the mock
              as a real screen so the empty space below the CTA reads as a phone
              rather than as an unfinished layout. Deliberately excluded from the
              puzzle — it is not a selectable layer.
            */}
            <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-7">
              <span className="absolute top-2.5 start-4 h-1.5 w-8 rounded-full bg-fg/12" />
              <span className="absolute top-2 end-4 flex items-center gap-1">
                <span className="size-1.5 rounded-full bg-fg/12" />
                <span className="h-1.5 w-4 rounded-sm bg-fg/12" />
              </span>
            </span>

            <span
              aria-hidden
              className="pointer-events-none absolute inset-x-0 bottom-0 h-[11%] border-t border-[var(--hairline)]"
            >
              <span className="absolute bottom-2.5 left-1/2 h-1 w-24 -translate-x-1/2 rounded-full bg-fg/14" />
            </span>

            {payload.mock.layers.map((layer) => (
              <Layer
                key={layer.id}
                layer={layer}
                state={layerState(layer)}
                onSelect={() => void submit(layer.id)}
              />
            ))}
          </div>
        </div>

        {/* ------------------------------------------------------------ options */}
        <div>
          <p className="text-[12.5px] text-subtle">اختر العنصر الخارج عن الشبكة</p>

          <div className="mt-3 grid gap-2.5">
            {payload.options.map((option, index) => {
              const isChosen = chosen === option.id;
              const isAnswer = correctId === option.id;
              const isWrong = isChosen && result != null && !result.correct;

              return (
                <button
                  key={option.id}
                  type="button"
                  disabled={chosen !== null}
                  onMouseEnter={() => setHovered(option.id)}
                  onMouseLeave={() => setHovered(null)}
                  onFocus={() => setHovered(option.id)}
                  onBlur={() => setHovered(null)}
                  onClick={() => void submit(option.id)}
                  className={cn(
                    'flex items-center justify-between gap-3 rounded-xl px-4 py-3.5 text-start',
                    'text-[14px] font-medium transition-all duration-150 disabled:cursor-default',
                    isAnswer
                      ? 'bg-success-500/14 text-success-400 ring-1 ring-inset ring-success-500/40'
                      : isWrong
                        ? 'bg-danger-500/14 text-danger-400 ring-1 ring-inset ring-danger-500/40'
                        : 'bg-raised text-fg hairline hover:bg-sunken hover:ring-1 hover:ring-inset hover:ring-brand-500/30',
                  )}
                >
                  <span className="flex items-center gap-3">
                    <span
                      className={cn(
                        'num grid size-6 place-items-center rounded-md text-[11px]',
                        isAnswer
                          ? 'bg-success-500/25'
                          : isWrong
                            ? 'bg-danger-500/25'
                            : 'bg-sunken text-subtle',
                      )}
                    >
                      {index + 1}
                    </span>
                    {option.label}
                  </span>
                  {isAnswer ? <CheckCircle className="size-[18px]" /> : null}
                  {isWrong ? <X className="size-[18px]" /> : null}
                </button>
              );
            })}
          </div>

          <div className="mt-4 rounded-xl bg-sunken px-4 py-3.5 text-[12px] leading-5 text-subtle">
            المدير الفني يقيس سرعة عينك قبل ذوقك. الإجابة تحت ٢٠ ثانية تُكسبك مكافأة إضافية.
          </div>
        </div>
      </div>

      {/* -------------------------------------------------------------- result */}
      <AnimatePresence>
        {result ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="fixed inset-0 z-50 grid place-items-center p-5"
          >
            <div className="absolute inset-0 bg-scrim backdrop-blur-md" />

            <motion.div
              initial={{ opacity: 0, y: 28, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
              className="glass relative z-10 w-full max-w-lg rounded-[var(--radius-panel)] p-6 shadow-lifted"
            >
              <div className="flex items-start gap-4">
                <span
                  className={cn(
                    'grid size-12 shrink-0 place-items-center rounded-2xl',
                    result.correct
                      ? 'bg-success-500/16 text-success-400'
                      : 'bg-warn-500/16 text-warn-400',
                  )}
                >
                  {result.correct ? (
                    <CheckCircle className="size-6" />
                  ) : (
                    <Target className="size-6" />
                  )}
                </span>

                <div className="min-w-0">
                  <h2 className="text-xl leading-tight font-bold">
                    {result.correct
                      ? timedOut
                        ? 'انتهى الوقت'
                        : 'عينك تعمل.'
                      : timedOut
                        ? 'انتهى الوقت'
                        : 'ليست هذه.'}
                  </h2>
                  <p className="mt-1.5 text-[13px] text-muted">
                    {result.correct ? (
                      <>
                        أجبت في{' '}
                        <span className="num font-semibold text-fg">
                          {formatSeconds(result.elapsed_ms)}
                        </span>
                        {result.elapsed_ms <= 20000 ? ' — وهذا سريع.' : '.'}
                      </>
                    ) : (
                      'لا مشكلة. هذا بالضبط ما ستتدرّب عليه ١٤ يومًا.'
                    )}
                  </p>
                </div>
              </div>

              {result.explanation ? (
                <div className="mt-5 rounded-xl border-s-2 border-brand-500/60 bg-brand-500/6 py-3.5 ps-4 pe-3">
                  <p className="text-[11px] font-semibold text-brand-400">لماذا</p>
                  <p className="mt-1.5 text-[13.5px] leading-[1.8] text-fg/90">
                    {result.explanation}
                  </p>
                </div>
              ) : null}

              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.25, type: 'spring', stiffness: 320, damping: 22 }}
                className="mt-5 flex items-center justify-between gap-4 rounded-xl bg-credit-500/12 px-4 py-3.5 ring-1 ring-inset ring-credit-500/25"
              >
                <span className="flex items-center gap-2.5 text-[13px] font-medium text-credit-400">
                  <Sparkle className="size-[18px]" />
                  أضيف إلى رصيدك
                </span>
                <span className="num text-lg font-bold text-credit-400">
                  {`+${result.credits_awarded}`}
                </span>
              </motion.div>

              <Button
                block
                size="lg"
                className="mt-6"
                onClick={() => onDone(result)}
                data-autofocus
              >
                ابدأ السبرنت · ١٤ يومًا
              </Button>

              <p className="mt-3 text-center text-[11.5px] text-subtle">
                {`رصيدك الآن ${result.balance} كريدت`}
              </p>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {submitting && !result ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-scrim backdrop-blur-sm">
          <div className="size-8 animate-spin rounded-full border-2 border-brand-400 border-t-transparent" />
        </div>
      ) : null}
    </div>
  );
}

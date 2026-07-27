'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CountdownRing } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Bolt, CheckCircle, Clock, Layers, Sparkle, Target, X } from '@/components/ui/icons';
import { completeDayOne } from '@/lib/data/repo';
import { formatSeconds } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { DayOneResult, MicroTaskPayload, MockLayer, StackLayer } from '@/types/database';

/**
 * The Day 1 Shock.
 *
 * A 60-second judgement task shown the instant onboarding completes — before any
 * tour, video or curriculum. Three shapes, one per track, because each track
 * trains a different kind of judgement:
 *
 *   spot_the_error  — foundations: catch a 3% misalignment
 *   layer_stack     — photoshop:   spot the destructive edit
 *   pick_statement  — ux:          tell a problem from a solution
 *
 * Correctness is decided by the server against a column the client cannot read,
 * so no answer key is in this bundle. Offline, the repository grades against the
 * bundled fallback.
 */

type ChoiceState = 'idle' | 'hover' | 'chosen' | 'answer' | 'wrong';

function ringFor(state: ChoiceState): string {
  switch (state) {
    case 'answer':
      return 'ring-2 ring-success-400 ring-offset-2 ring-offset-[var(--surface-sunken)]';
    case 'wrong':
      return 'ring-2 ring-danger-400 ring-offset-2 ring-offset-[var(--surface-sunken)]';
    case 'chosen':
      return 'ring-2 ring-accent ring-offset-2 ring-offset-[var(--surface-sunken)]';
    case 'hover':
      return 'ring-2 ring-accent/50';
    default:
      return '';
  }
}

interface CanvasProps {
  stateFor: (id: string) => ChoiceState;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
}

/* -------------------------------------------------------------------------- */
/* spot_the_error — a phone screen with one misaligned element                 */
/* -------------------------------------------------------------------------- */

function MockLayerView({
  layer,
  state,
  onSelect,
}: {
  layer: MockLayer;
  state: ChoiceState;
  onSelect: () => void;
}) {
  const body = () => {
    switch (layer.type) {
      case 'pill':
        return (
          <span className="w-full rounded-full bg-accent-wash px-3 py-1.5 text-[11px] font-medium text-accent-ink">
            {layer.text}
          </span>
        );
      case 'heading':
        return <span className="title w-full text-[19px] text-fg">{layer.text}</span>;
      case 'body':
        return <span className="w-full text-[12.5px] leading-[1.75] text-muted">{layer.text}</span>;
      case 'card':
        return (
          <span className="w-full rounded-xl bg-raised px-3 py-3 text-[12px] font-medium text-fg hairline">
            {layer.text}
          </span>
        );
      case 'button':
        return (
          <span className="w-full rounded-xl bg-action px-3 py-3 text-center text-[13px] font-semibold text-action-fg">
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
      className={cn(
        'absolute flex cursor-pointer items-center rounded-xl text-start',
        'transition-[box-shadow,transform] duration-200',
        ringFor(state),
      )}
      style={{
        /*
         * Logical positioning: `insetInlineStart` resolves to `right` under
         * dir="rtl", so one set of percentages describes the mock correctly with
         * no mirrored copy of the data.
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

function SpotTheError({
  payload,
  stateFor,
  onSelect,
  onHover,
}: CanvasProps & { payload: Extract<MicroTaskPayload, { variant: 'spot_the_error' }> }) {
  return (
    <div className="panel overflow-hidden p-4">
      <div className="mb-3 flex items-center justify-between px-1">
        <span className="text-[11.5px] text-subtle">{payload.mock.title}</span>
        <span className="num text-[10.5px] text-subtle">390 × 844</span>
      </div>

      <div
        className="dot-bg relative mx-auto w-full max-w-[360px] overflow-hidden rounded-2xl bg-sunken hairline"
        style={{ aspectRatio: '390 / 560' }}
        onMouseLeave={() => onHover(null)}
      >
        {/* Device chrome — decorative, never selectable, never part of the puzzle. */}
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
          <MockLayerView
            key={layer.id}
            layer={layer}
            state={stateFor(layer.id)}
            onSelect={() => onSelect(layer.id)}
          />
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* layer_stack — a PSD layer list with one destructive step                    */
/* -------------------------------------------------------------------------- */

const KIND_LABELS: Record<StackLayer['kind'], string> = {
  text: 'نص',
  adjustment: 'تعديل',
  raster: 'بكسل',
  smart: 'Smart',
  group: 'مجموعة',
};

function LayerStack({
  payload,
  stateFor,
  onSelect,
  onHover,
}: CanvasProps & { payload: Extract<MicroTaskPayload, { variant: 'layer_stack' }> }) {
  return (
    <div className="panel overflow-hidden p-4">
      <div className="mb-3 flex items-center gap-2 px-1">
        <Layers className="size-4 text-subtle" />
        <span dir="ltr" className="num text-[11.5px] text-subtle">
          {payload.stack.title}
        </span>
      </div>

      <ul className="space-y-1.5" onMouseLeave={() => onHover(null)}>
        {payload.stack.layers.map((layer, index) => {
          const state = stateFor(layer.id);
          const selectable = payload.options.some((o) => o.id === layer.id);

          return (
            <li key={layer.id}>
              <button
                type="button"
                disabled={!selectable}
                onMouseEnter={() => onHover(layer.id)}
                onClick={() => onSelect(layer.id)}
                className={cn(
                  'flex w-full items-start gap-3 rounded-xl px-3.5 py-3 text-start transition-all duration-150',
                  selectable ? 'cursor-pointer bg-raised hairline' : 'cursor-default bg-sunken/60',
                  ringFor(state),
                )}
              >
                {/* Kind chip — makes the stack read as a real layers panel. */}
                <span
                  className={cn(
                    'mt-0.5 grid size-8 shrink-0 place-items-center rounded-md text-[9.5px] font-semibold',
                    layer.kind === 'adjustment'
                      ? 'bg-info-500/16 text-info-400'
                      : layer.kind === 'smart'
                        ? 'bg-accent-wash text-accent-ink'
                        : layer.kind === 'group'
                          ? 'bg-sunken text-subtle'
                          : 'bg-raised text-muted ring-1 ring-inset ring-[var(--hairline)]',
                  )}
                >
                  {KIND_LABELS[layer.kind]}
                </span>

                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-2">
                    <span className="num text-[10px] text-subtle">
                      {String(payload.stack.layers.length - index).padStart(2, '0')}
                    </span>
                    <span className="truncate text-[13.5px] font-medium text-fg">{layer.name}</span>
                  </span>
                  <span className="mt-0.5 block text-[11.5px] leading-5 text-muted">
                    {layer.note}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* pick_statement — four statements, one is a problem                          */
/* -------------------------------------------------------------------------- */

function PickStatement({
  payload,
  stateFor,
  onSelect,
  onHover,
}: CanvasProps & { payload: Extract<MicroTaskPayload, { variant: 'pick_statement' }> }) {
  return (
    <div className="panel overflow-hidden p-4">
      <div className="guide mb-4 ps-4">
        <p className="overline">سياق العميل</p>
        <p className="mt-1.5 text-[13px] leading-[1.8] text-muted">{payload.context}</p>
      </div>

      <ul className="space-y-2" onMouseLeave={() => onHover(null)}>
        {payload.statements.map((statement, index) => (
          <li key={statement.id}>
            <button
              type="button"
              onMouseEnter={() => onHover(statement.id)}
              onClick={() => onSelect(statement.id)}
              className={cn(
                'flex w-full items-start gap-3 rounded-xl bg-raised px-3.5 py-3.5 text-start hairline',
                'cursor-pointer transition-all duration-150',
                ringFor(stateFor(statement.id)),
              )}
            >
              <span className="num mt-0.5 grid size-6 shrink-0 place-items-center rounded-md bg-sunken text-[11px] text-subtle">
                {index + 1}
              </span>
              <span className="text-[13px] leading-[1.8] text-fg">{statement.text}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Main                                                                       */
/* -------------------------------------------------------------------------- */

export function DayOneShock({
  taskId,
  payload,
  trackTitle,
  onDone,
}: {
  taskId: string;
  payload: MicroTaskPayload;
  trackTitle: string;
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

  /* Number keys pick an option — faster than aiming with a cursor. */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (settled.current) return;
      const option = payload.options[Number.parseInt(event.key, 10) - 1];
      if (option) {
        event.preventDefault();
        void submit(option.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [payload.options, submit]);

  /* A correct answer identifies itself; a wrong one does not reveal the key, so
     the explanation carries the teaching instead. */
  const correctId = result?.correct ? chosen : null;

  const stateFor = useCallback(
    (id: string): ChoiceState => {
      if (result) {
        if (correctId === id) return 'answer';
        if (chosen === id && !result.correct) return 'wrong';
        return 'idle';
      }
      if (chosen === id) return 'chosen';
      if (hovered === id) return 'hover';
      return 'idle';
    },
    [result, correctId, chosen, hovered],
  );

  const onSelect = useCallback((id: string) => void submit(id), [submit]);
  const timedOut = chosen === '__timeout__';

  const canvas = () => {
    const shared = { stateFor, onSelect, onHover: setHovered };
    switch (payload.variant) {
      case 'spot_the_error':
        return <SpotTheError payload={payload} {...shared} />;
      case 'layer_stack':
        return <LayerStack payload={payload} {...shared} />;
      case 'pick_statement':
        return <PickStatement payload={payload} {...shared} />;
      default:
        return null;
    }
  };

  return (
    <div className="w-full">
      {/* ------------------------------------------------------------- header */}
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div className="min-w-0 flex-1">
          <Badge tone="credit" icon={<Bolt className="size-3.5" />}>
            مهمة اليوم الأول · {trackTitle}
          </Badge>
          <h1 className="display-3 mt-3.5">{payload.prompt}</h1>
          <p className="mt-2.5 flex items-center gap-1.5 text-[13px] text-muted">
            <Clock className="size-4" />
            اضغط على العنصر مباشرة، أو استخدم الأرقام ١–٤
          </p>
        </div>

        <div className="flex flex-col items-center gap-1.5">
          <CountdownRing remaining={remaining} total={limit} size={72} />
          <span className="text-[10.5px] text-subtle">ثانية متبقية</span>
        </div>
      </div>

      {/* ------------------------------------------------------------- canvas */}
      <div className="mt-7 grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
        {canvas()}

        <div>
          <p className="overline">اختر إجابة واحدة</p>

          <div className="mt-3 grid gap-2.5">
            {payload.options.map((option, index) => {
              const state = stateFor(option.id);
              const isAnswer = state === 'answer';
              const isWrong = state === 'wrong';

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
                        : 'bg-raised text-fg hairline hover:bg-sunken hover:ring-1 hover:ring-inset hover:ring-accent/30',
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

          <p className="mt-4 rounded-xl bg-sunken px-4 py-3.5 text-[12px] leading-[1.7] text-subtle">
            المدير الفني يقيس سرعة حكمك قبل ذوقك. الإجابة تحت ٢٠ ثانية تُكسبك مكافأة إضافية.
          </p>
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
                  <h2 className="display-3">
                    {timedOut ? 'انتهى الوقت' : result.correct ? 'حكمك صحيح.' : 'ليست هذه.'}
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
                <div className="guide mt-5 ps-4">
                  <p className="overline text-accent-ink">لماذا</p>
                  <p className="mt-1.5 text-[13.5px] leading-[1.85] text-fg/90">
                    {result.explanation}
                  </p>
                </div>
              ) : null}

              {/*
                Where they landed, not what they won.
                This used to be a credit payout. A number telling you that you
                beat four out of five people is a stronger reason to keep going
                than a balance you did not ask for — and it does not quietly
                promise that finishing tasks pays for the course.
              */}
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.25, type: 'spring', stiffness: 320, damping: 22 }}
                className="mt-5 rounded-xl bg-accent-wash px-4 py-3.5 ring-1 ring-inset ring-accent/25"
              >
                <div className="flex items-center justify-between gap-4">
                  <span className="flex items-center gap-2.5 text-[13px] font-medium text-accent-ink">
                    <Sparkle className="size-[18px]" />
                    ترتيبك بين من جرّبوا
                  </span>
                  <span className="text-lg font-bold text-accent-ink">
                    <span className="num">{result.percentile}</span>%
                  </span>
                </div>
                <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-fg/12">
                  <motion.div
                    className="h-full rounded-full bg-accent"
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: result.percentile / 100 }}
                    transition={{ delay: 0.4, duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
                    style={{ transformOrigin: 'right center' }}
                  />
                </div>
              </motion.div>

              <Button block size="lg" className="mt-6" onClick={() => onDone(result)} data-autofocus>
                ابدأ المسار · أول تحدٍّ مجاني
              </Button>

              <p className="mt-3 text-center text-[11.5px] leading-5 text-subtle">
                التحدي الأول كامل بلا مقابل — البريف، الشرح، ونقد ماجد أحمد على تسليمك.
              </p>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {submitting && !result ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-scrim backdrop-blur-sm">
          <div className="size-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
        </div>
      ) : null}
    </div>
  );
}

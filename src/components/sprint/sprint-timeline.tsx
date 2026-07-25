'use client';

import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { Check, Lock, Target } from '@/components/ui/icons';
import { cn } from '@/lib/utils';
import type { BoardDay } from '@/lib/data/repo';

type NodeState = 'complete' | 'active' | 'available' | 'locked';

function stateFor(day: BoardDay, currentDay: number): NodeState {
  if (day.totalCount > 0 && day.completedCount >= day.totalCount) return 'complete';
  if (!day.unlocked) return 'locked';
  if (day.day.day_number === currentDay) return 'active';
  return 'available';
}

/**
 * The 14-day sprint rail.
 *
 * Doubles as the day selector for the panel below. In an RTL document the track
 * naturally runs right-to-left, which matches how the dates read — day 1 sits at
 * the inline start (visually the right) with no mirroring code.
 */
export function SprintTimeline({
  days,
  currentDay,
  selected,
  onSelect,
}: {
  days: BoardDay[];
  currentDay: number;
  selected: number;
  onSelect: (dayNumber: number) => void;
}) {
  const railRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLButtonElement>(null);

  // Keep the chosen day visible without yanking the whole page.
  useEffect(() => {
    activeRef.current?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [selected]);

  const completedDays = days.filter((d) => d.totalCount > 0 && d.completedCount >= d.totalCount).length;

  return (
    <section className="panel overflow-hidden" aria-label="متتبّع السبرنت">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
        <div>
          <h2 className="text-[15px] font-semibold">خط زمني · ١٤ يومًا</h2>
          <p className="mt-0.5 text-[12.5px] text-muted">
            <span className="num">{completedDays}</span> من <span className="num">{days.length}</span>{' '}
            يوم مكتمل
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-subtle">
          {[
            ['bg-success-500', 'مكتمل'],
            ['bg-brand-500', 'متاح'],
            ['bg-line-strong', 'مقفل'],
          ].map(([dot, label]) => (
            <span key={label} className="flex items-center gap-1.5">
              <span className={cn('size-2 rounded-full', dot)} />
              {label}
            </span>
          ))}
        </div>
      </div>

      <div ref={railRef} className="no-scrollbar mt-5 overflow-x-auto px-5 pb-5">
        <div className="relative flex min-w-max items-start gap-0">
          {/* Track behind the nodes. */}
          <span
            aria-hidden
            className="absolute top-[19px] start-5 end-5 h-0.5 rounded-full bg-line"
          />
          <motion.span
            aria-hidden
            className="absolute top-[19px] start-5 h-0.5 rounded-full bg-success-500/70"
            initial={{ width: 0 }}
            animate={{
              width: `calc(${(Math.max(0, completedDays - 1) / Math.max(1, days.length - 1)) * 100}% - 0px)`,
            }}
            transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          />

          {days.map((day) => {
            const state = stateFor(day, currentDay);
            const isSelected = day.day.day_number === selected;

            return (
              <button
                key={day.day.id}
                ref={isSelected ? activeRef : undefined}
                type="button"
                onClick={() => onSelect(day.day.day_number)}
                aria-current={isSelected ? 'step' : undefined}
                aria-label={`اليوم ${day.day.day_number}: ${day.day.title}${state === 'locked' ? ' — مقفل' : ''}`}
                className="group relative flex w-[88px] shrink-0 flex-col items-center gap-2 px-1.5 sm:w-[100px]"
              >
                <span
                  className={cn(
                    'relative z-10 grid size-10 place-items-center text-[13px] font-semibold transition-all duration-200',
                    day.day.is_milestone ? 'rounded-[10px] rotate-45' : 'rounded-full',
                    state === 'complete' && 'bg-success-500 text-white',
                    state === 'active' && 'bg-brand-500 text-white glow-brand',
                    state === 'available' && 'bg-raised text-fg ring-1 ring-inset ring-brand-500/40',
                    state === 'locked' && 'bg-sunken text-subtle ring-1 ring-inset ring-[var(--hairline)]',
                    isSelected && 'scale-110',
                  )}
                >
                  <span className={day.day.is_milestone ? '-rotate-45' : undefined}>
                    {state === 'complete' ? (
                      <Check className="size-[18px]" />
                    ) : day.day.is_milestone && state !== 'locked' ? (
                      <Target className="size-[17px]" />
                    ) : (
                      <span className="num">{day.day.day_number}</span>
                    )}
                  </span>

                  {state === 'locked' ? (
                    <span
                      className={cn(
                        'absolute -top-1 -end-1 grid size-4 place-items-center rounded-full',
                        'bg-canvas text-subtle ring-1 ring-[var(--hairline)]',
                        day.day.is_milestone && '-rotate-45',
                      )}
                    >
                      <Lock className="size-2.5" />
                    </span>
                  ) : null}
                </span>

                <span
                  className={cn(
                    'line-clamp-2 hyphens-auto text-balance break-words text-center',
                    'text-[10.5px] leading-[1.45] transition-colors',
                    isSelected
                      ? 'font-semibold text-fg'
                      : state === 'locked'
                        ? 'text-subtle'
                        : 'text-muted group-hover:text-fg',
                  )}
                >
                  {day.day.title}
                </span>

                {isSelected ? (
                  <motion.span
                    layoutId="timeline-selected"
                    className="absolute -bottom-1 h-0.5 w-8 rounded-full bg-brand-500"
                    transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

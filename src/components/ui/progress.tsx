'use client';

import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { clamp } from '@/lib/utils';

export function ProgressBar({
  value,
  max = 100,
  tone = 'brand',
  className,
  showLabel = false,
  label,
}: {
  value: number;
  max?: number;
  tone?: 'brand' | 'credit' | 'success' | 'danger';
  className?: string;
  showLabel?: boolean;
  label?: string;
}) {
  const pct = max > 0 ? clamp((value / max) * 100, 0, 100) : 0;
  const tones = {
    brand: 'bg-brand-500',
    credit: 'bg-credit-500',
    success: 'bg-success-500',
    danger: 'bg-danger-500',
  } as const;

  return (
    <div className={cn('w-full', className)}>
      {showLabel ? (
        <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[11.5px] text-subtle">
          <span>{label}</span>
          <span className="num">{`${Math.round(pct)}%`}</span>
        </div>
      ) : null}
      <div
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
        className="h-1.5 w-full overflow-hidden rounded-full bg-sunken"
      >
        {/*
          `transformOrigin: right` — in an RTL layout the bar must grow from the
          right edge. A width animation would work too but scaleX is cheaper.
        */}
        <motion.div
          className={cn('h-full rounded-full', tones[tone])}
          initial={{ scaleX: 0 }}
          animate={{ scaleX: pct / 100 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          style={{ transformOrigin: 'right center' }}
        />
      </div>
    </div>
  );
}

export function ProgressRing({
  value,
  max = 100,
  size = 56,
  thickness = 5,
  tone = 'brand',
  children,
  className,
}: {
  value: number;
  max?: number;
  size?: number;
  thickness?: number;
  tone?: 'brand' | 'credit' | 'success';
  children?: React.ReactNode;
  className?: string;
}) {
  const pct = max > 0 ? clamp((value / max) * 100, 0, 100) : 0;
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokes = {
    brand: 'stroke-brand-500',
    credit: 'stroke-credit-500',
    success: 'stroke-success-500',
  } as const;

  return (
    <div className={cn('relative grid place-items-center', className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={thickness}
          className="stroke-sunken"
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={thickness}
          strokeLinecap="round"
          className={strokes[tone]}
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: circumference * (1 - pct / 100) }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-[12px] font-semibold tnum">
        {children ?? `${Math.round(pct)}%`}
      </span>
    </div>
  );
}

/**
 * Countdown ring for the Day 1 Shock. Colour escalates as time runs out, which
 * does more for urgency than a numeric timer alone.
 */
export function CountdownRing({
  remaining,
  total,
  size = 68,
}: {
  remaining: number;
  total: number;
  size?: number;
}) {
  const ratio = total > 0 ? clamp(remaining / total, 0, 1) : 0;
  const thickness = 5;
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const urgency = ratio > 0.5 ? 'stroke-success-500' : ratio > 0.2 ? 'stroke-warn-500' : 'stroke-danger-500';

  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={thickness}
          className="stroke-sunken"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={thickness}
          strokeLinecap="round"
          className={cn(urgency, 'transition-[stroke,stroke-dashoffset] duration-500 ease-linear')}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - ratio)}
        />
      </svg>
      <span
        className={cn(
          'absolute inset-0 grid place-items-center num text-[17px] font-semibold',
          ratio <= 0.2 ? 'text-danger-400' : 'text-fg',
        )}
      >
        {Math.ceil(remaining)}
      </span>
    </div>
  );
}

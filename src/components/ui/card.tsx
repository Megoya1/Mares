import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function Card({
  children,
  className,
  glass = false,
  interactive = false,
  ...rest
}: {
  children: ReactNode;
  className?: string;
  glass?: boolean;
  interactive?: boolean;
} & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        glass ? 'glass rounded-[var(--radius-card)] shadow-ambient' : 'panel',
        interactive &&
          'transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:shadow-lifted',
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  subtitle,
  action,
  icon,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex items-start justify-between gap-4 px-5 pt-5 pb-4', className)}>
      <div className="flex min-w-0 items-start gap-3">
        {icon ? (
          <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-raised text-accent-ink">
            {icon}
          </span>
        ) : null}
        <div className="min-w-0">
          <h3 className="truncate text-[15px] leading-6 font-semibold text-fg">{title}</h3>
          {subtitle ? <p className="mt-0.5 text-[13px] leading-5 text-muted">{subtitle}</p> : null}
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function CardBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('px-5 pb-5', className)}>{children}</div>;
}

export function CardFooter({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('hairline-t flex items-center gap-3 px-5 py-3.5', className)}>{children}</div>
  );
}

/** Section label — small caps-ish eyebrow used above content blocks. */
export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn('text-[11px] leading-4 font-semibold tracking-wide text-subtle', className)}>
      {children}
    </p>
  );
}

export function Stat({
  label,
  value,
  hint,
  icon,
  tone = 'default',
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: 'default' | 'brand' | 'credit' | 'success';
  className?: string;
}) {
  const tones = {
    default: 'text-fg',
    brand: 'text-accent-ink',
    credit: 'text-credit-400',
    success: 'text-success-400',
  } as const;

  return (
    <div className={cn('panel flex items-center gap-3.5 p-4', className)}>
      {icon ? (
        <span
          className={cn(
            'grid size-10 shrink-0 place-items-center rounded-xl bg-raised',
            tones[tone],
          )}
        >
          {icon}
        </span>
      ) : null}
      <div className="min-w-0">
        <p className="text-[11.5px] leading-4 text-subtle">{label}</p>
        <p className={cn('mt-0.5 text-xl leading-7 font-semibold tnum', tones[tone])}>{value}</p>
        {hint ? <p className="mt-0.5 truncate text-[11.5px] leading-4 text-subtle">{hint}</p> : null}
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  body,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  body?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'dot-bg flex flex-col items-center justify-center rounded-[var(--radius-card)] px-6 py-14 text-center hairline',
        className,
      )}
    >
      {icon ? (
        <span className="mb-4 grid size-12 place-items-center rounded-2xl bg-raised text-subtle">
          {icon}
        </span>
      ) : null}
      <h3 className="text-[15px] font-semibold text-fg">{title}</h3>
      {body ? <p className="mt-1.5 max-w-sm text-[13.5px] leading-6 text-muted">{body}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

'use client';

import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';

type Variant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger' | 'credit' | 'outline';
type Size = 'sm' | 'md' | 'lg';

const VARIANTS: Record<Variant, string> = {
  /*
   * The primary action is an ink inversion, not a coloured gradient: near-white
   * on near-black in dark mode and the reverse in light. It is the single
   * highest-contrast thing on any screen, which is exactly what a primary
   * action should be — and it never competes with the learner's own work.
   */
  primary: 'bg-action text-action-fg hover:bg-action-hover',
  /* The accent fill carries dark ink. White on lime would be unreadable. */
  accent: 'bg-accent text-accent-on hover:brightness-105 glow-accent',
  secondary: 'bg-raised text-fg hairline hover:bg-sunken',
  outline: 'bg-transparent text-fg border border-line-strong hover:bg-raised',
  ghost: 'bg-transparent text-muted hover:bg-raised hover:text-fg',
  danger: 'bg-danger-500/12 text-danger-400 hairline hover:bg-danger-500/20',
  credit: 'bg-credit-500 text-[oklch(22%_0.05_70)] hover:bg-credit-400 glow-credit',
};

const SIZES: Record<Size, string> = {
  sm: 'h-8 gap-1.5 px-3 text-[13px] rounded-lg',
  md: 'h-10 gap-2 px-4 text-sm rounded-xl',
  lg: 'h-12 gap-2.5 px-6 text-[15px] rounded-xl',
};

interface CommonProps {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  block?: boolean;
  /** Rendered before the label — visually on the right in RTL. */
  icon?: ReactNode;
  /** Rendered after the label — visually on the left in RTL. */
  trailing?: ReactNode;
}

const shell =
  'relative inline-flex select-none items-center justify-center font-medium whitespace-nowrap ' +
  'transition-[background-color,color,box-shadow,transform] duration-150 ' +
  'active:scale-[0.985] disabled:pointer-events-none disabled:opacity-45';

function Spinner() {
  return (
    <span
      aria-hidden
      className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent opacity-70"
    />
  );
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & CommonProps;

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    block = false,
    icon,
    trailing,
    className,
    children,
    disabled,
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(shell, VARIANTS[variant], SIZES[size], block && 'w-full', className)}
      {...rest}
    >
      {loading ? <Spinner /> : icon}
      {children}
      {!loading && trailing}
    </button>
  );
});

export function ButtonLink({
  href,
  variant = 'primary',
  size = 'md',
  block = false,
  icon,
  trailing,
  className,
  children,
  external = false,
  ...rest
}: CommonProps & {
  href: string;
  className?: string;
  children?: ReactNode;
  external?: boolean;
} & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>) {
  const classes = cn(shell, VARIANTS[variant], SIZES[size], block && 'w-full', className);

  if (external) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={classes} {...rest}>
        {icon}
        {children}
        {trailing}
      </a>
    );
  }

  return (
    <Link href={href} className={classes} {...rest}>
      {icon}
      {children}
      {trailing}
    </Link>
  );
}

export function IconButton({
  label,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        'grid size-9 place-items-center rounded-xl text-muted transition-colors',
        'hover:bg-raised hover:text-fg disabled:pointer-events-none disabled:opacity-40',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

'use client';

import { type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ThemeToggle } from '@/components/theme';
import { Badge } from '@/components/ui/badge';
import { ButtonLink } from '@/components/ui/button';
import { Grid, Layers, Logo, Target, Users } from '@/components/ui/icons';
import { useRepo } from '@/hooks/use-repo';
import { DIRECTOR, getCohortOverview } from '@/lib/data/admin';
import { cn } from '@/lib/utils';

/**
 * Admin shell — the art director's chrome.
 *
 * Deliberately distinct from the student studio: a horizontal tab bar instead of
 * a sidebar, the director's own identity in the header instead of a credits
 * chip, and no gamification anywhere. A reviewer and a learner should never be
 * confused about which product they are looking at.
 */

const NAV = [
  { href: '/admin', label: 'نظرة عامة', icon: <Grid className="size-[17px]" /> },
  { href: '/admin/review', label: 'قائمة المراجعة', icon: <Target className="size-[17px]" /> },
  { href: '/admin/learners', label: 'المتدربون', icon: <Users className="size-[17px]" /> },
  { href: '/admin/curriculum', label: 'المنهج', icon: <Layers className="size-[17px]" /> },
];

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { data: overview } = useRepo(() => getCohortOverview(), []);

  return (
    <div className="min-h-dvh bg-canvas-deep">
      <header
        className="glass-flat sticky top-0 z-40 border-b border-[var(--hairline)]"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          {/* ------------------------------------------------------- identity */}
          <div className="flex h-16 items-center gap-4">
            <Link href="/admin" className="flex shrink-0 items-center gap-2.5">
              <Logo className="size-8 rounded-[9px]" />
              <span className="flex flex-col leading-none">
                <span className="latin text-[14px] font-semibold">Design OS</span>
                <span className="mt-0.5 text-[10.5px] text-subtle">لوحة الإدارة</span>
              </span>
            </Link>

            <span aria-hidden className="hairline-s hidden h-7 sm:block" />

            <div className="hidden min-w-0 items-center gap-2.5 sm:flex">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent-wash text-[13px] font-semibold text-accent-ink">
                {DIRECTOR.initial}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-medium">{DIRECTOR.name}</span>
                <span className="block truncate text-[10.5px] text-subtle">{DIRECTOR.role}</span>
              </span>
            </div>

            <div className="ms-auto flex items-center gap-2">
              {overview && overview.awaitingReview > 0 ? (
                <Badge tone="warn" dot>
                  <span className="num">{overview.awaitingReview}</span> بانتظار المراجعة
                </Badge>
              ) : null}
              {overview?.isDemo ? <Badge tone="neutral">بيانات عرض</Badge> : null}
              <ThemeToggle />
              <ButtonLink href="/dashboard" size="sm" variant="outline">
                عرض المتدرب
              </ButtonLink>
            </div>
          </div>

          {/* ------------------------------------------------------------ tabs */}
          <nav className="-mb-px flex gap-1 overflow-x-auto no-scrollbar">
            {NAV.map((item) => {
              const active =
                item.href === '/admin'
                  ? pathname === '/admin'
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-3 text-[13.5px] transition-colors',
                    active
                      ? 'border-accent font-medium text-fg'
                      : 'border-transparent text-muted hover:text-fg',
                  )}
                >
                  {item.icon}
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      <main id="main" className="mx-auto max-w-7xl px-4 py-7 sm:px-6">
        {children}
      </main>
    </div>
  );
}

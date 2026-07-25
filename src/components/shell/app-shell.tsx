'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { ThemeToggle } from '@/components/theme';
import { SyncIndicator } from '@/components/shell/sync-indicator';
import { IconButton, Button, ButtonLink } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import {
  Calendar,
  Coin,
  Grid,
  Layers,
  Logo,
  Menu,
  Refresh,
  Settings,
  Sparkle,
  Trophy,
  X,
} from '@/components/ui/icons';
import { useOffline } from '@/components/offline-provider';
import { useRepo } from '@/hooks/use-repo';
import { getCredits, hasCompletedOnboarding, signOutLocal } from '@/lib/data/repo';
import { metaGet } from '@/lib/offline/db';
import { getSupabaseBrowser } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/env';
import { creditsLabel, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

const NAV = [
  { href: '/dashboard', label: 'متتبّع السبرنت', icon: <Grid className="size-[18px]" /> },
  { href: '/review-room', label: 'غرفة المراجعة', icon: <Calendar className="size-[18px]" /> },
  { href: '/portfolio', label: 'مصدّر الأعمال', icon: <Trophy className="size-[18px]" /> },
  { href: '/settings', label: 'الإعدادات', icon: <Settings className="size-[18px]" /> },
];

/* -------------------------------------------------------------------------- */
/* Credits                                                                    */
/* -------------------------------------------------------------------------- */

function CreditsChip() {
  const { data } = useRepo(() => getCredits(), []);
  const balance = data?.balance ?? 0;

  /*
   * The "earning" feel comes from re-keying the motion element on the balance,
   * not from effect-driven state: React remounts the span whenever the number
   * changes and replays the entry animation. No setState, no timers, no
   * cascading render.
   */
  return (
    <Link
      href="/settings#credits"
      className={cn(
        'relative flex h-9 items-center gap-2 rounded-xl bg-credit-500/12 px-3',
        'text-[12.5px] font-semibold text-credit-400 ring-1 ring-inset ring-credit-500/25',
        'transition-colors hover:bg-credit-500/18',
      )}
      aria-label={`رصيدك ${balance} ${creditsLabel(balance)}`}
    >
      <Coin className="size-4" />
      <motion.span
        key={balance}
        initial={{ y: -8, opacity: 0, scale: 0.85 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        transition={{ type: 'spring', stiffness: 420, damping: 26 }}
        className="num"
      >
        {formatNumber(balance)}
      </motion.span>
      <span className="hidden md:inline">كريدت</span>
    </Link>
  );
}

/* -------------------------------------------------------------------------- */
/* Guard                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Client-side gate. `proxy.ts` already redirects unauthenticated navigations,
 * but that does not run in a static-export deployment or on a client-side route
 * transition — and the app must also let an offline learner through on a cached
 * session. So: block only when we can positively prove there is no session.
 */
function useStudioGuard() {
  const router = useRouter();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const supabase = getSupabaseBrowser();

      if (!isSupabaseConfigured || !supabase) {
        // Demo mode: the only requirement is having been through onboarding.
        const onboarded = await hasCompletedOnboarding();
        if (!cancelled) {
          if (!onboarded) router.replace('/onboarding');
          else setChecked(true);
        }
        return;
      }

      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (cancelled) return;

      if (!session) {
        if (navigator.onLine) {
          router.replace(`/login?next=${encodeURIComponent(window.location.pathname)}`);
          return;
        }
        // Offline with no cached session: let them read the local cache rather
        // than showing a login form they cannot complete.
      }

      setChecked(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [router]);

  return checked;
}

/* -------------------------------------------------------------------------- */
/* Shell                                                                      */
/* -------------------------------------------------------------------------- */

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const ready = useStudioGuard();
  const { updateReady, applyUpdate } = useOffline();
  const [drawer, setDrawer] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const { data: name } = useRepo(() => metaGet<string>('user.name'), []);

  const initial = (name ?? 'م').trim().charAt(0);

  if (!ready) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <div className="flex flex-col items-center gap-3">
          <Logo className="size-10 rounded-xl" />
          <div className="size-5 animate-spin rounded-full border-2 border-brand-400 border-t-transparent" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh">
      {/* --------------------------------------------------------- top bar */}
      <header
        className="glass-flat sticky top-0 z-40 border-b border-[var(--hairline)]"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
          <IconButton label="القائمة" className="lg:hidden" onClick={() => setDrawer(true)}>
            <Menu className="size-5" />
          </IconButton>

          <Link href="/dashboard" className="flex shrink-0 items-center gap-2.5">
            <Logo className="size-8 rounded-[9px]" />
            <span className="hidden text-[15px] font-semibold tracking-tight sm:inline">
              Design OS
            </span>
          </Link>

          <nav className="mx-2 hidden flex-1 items-center gap-1 lg:flex">
            {NAV.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'flex items-center gap-2 rounded-xl px-3 py-2 text-[13.5px] transition-colors',
                    active
                      ? 'bg-raised font-medium text-fg'
                      : 'text-muted hover:bg-raised hover:text-fg',
                  )}
                  aria-current={active ? 'page' : undefined}
                >
                  {item.icon}
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="ms-auto flex items-center gap-2">
            <CreditsChip />
            <SyncIndicator />
            <ThemeToggle className="hidden sm:grid" />
            <button
              type="button"
              onClick={() => setSignOutOpen(true)}
              className="grid size-9 place-items-center rounded-xl bg-brand-500/15 text-[13px] font-semibold text-brand-400 ring-1 ring-inset ring-brand-500/25 transition-colors hover:bg-brand-500/25"
              aria-label="الحساب"
            >
              {initial}
            </button>
          </div>
        </div>

        {/* New service worker installed: offer the refresh, never force it. */}
        <AnimatePresence>
          {updateReady ? (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden border-t border-[var(--hairline)] bg-brand-500/10"
            >
              <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
                <p className="flex items-center gap-2 text-[12.5px] text-brand-300">
                  <Sparkle className="size-4" />
                  يوجد إصدار أحدث من الاستوديو.
                </p>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<Refresh className="size-3.5" />}
                  onClick={applyUpdate}
                >
                  تحديث
                </Button>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </header>

      {/* ---------------------------------------------------------- content */}
      <div className="mx-auto flex max-w-7xl gap-6 px-4 sm:px-6">
        {/* Desktop sidebar */}
        <aside className="sticky top-24 hidden h-[calc(100dvh-8rem)] w-56 shrink-0 py-6 lg:block">
          <nav className="space-y-1">
            {NAV.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] transition-colors',
                    active
                      ? 'bg-brand-500/12 font-medium text-brand-400 ring-1 ring-inset ring-brand-500/22'
                      : 'text-muted hover:bg-raised hover:text-fg',
                  )}
                >
                  {item.icon}
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="panel mt-6 p-4">
            <div className="flex items-center gap-2 text-brand-400">
              <Layers className="size-4" />
              <p className="text-[12px] font-semibold">سبرنت الهوية</p>
            </div>
            <p className="mt-2 text-[11.5px] leading-5 text-subtle">
              يوم واحد يُفتح كل يوم. المهام المتاحة لا تنتظر — التسليم المتأخر يظهر للمديرة الفنية.
            </p>
          </div>
        </aside>

        <main id="main" className="min-w-0 flex-1 py-6 pb-24 lg:pb-10">
          {children}
        </main>
      </div>

      {/* ------------------------------------------------- mobile bottom nav */}
      <nav
        className="glass-flat fixed inset-x-0 bottom-0 z-40 border-t border-[var(--hairline)] lg:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="mx-auto grid max-w-md grid-cols-4">
          {NAV.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex flex-col items-center gap-1 py-2.5 text-[10.5px] transition-colors',
                  active ? 'text-brand-400' : 'text-subtle',
                )}
              >
                {item.icon}
                {item.label.replace('متتبّع ', '').replace('مصدّر ', '').replace('غرفة ', '')}
              </Link>
            );
          })}
        </div>
      </nav>

      {/* ------------------------------------------------------ mobile drawer */}
      <AnimatePresence>
        {drawer ? (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-scrim backdrop-blur-sm"
              onClick={() => setDrawer(false)}
            />
            {/*
              Slides in from the inline-start edge (the right, in RTL). `x: '100%'`
              is correct here precisely because the panel is anchored with
              `start-0` inside an RTL document.
            */}
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="glass absolute inset-y-0 start-0 w-[19rem] max-w-[85vw] p-5 shadow-lifted"
            >
              <div className="flex items-center justify-between">
                <Link
                  href="/dashboard"
                  onClick={() => setDrawer(false)}
                  className="flex items-center gap-2.5"
                >
                  <Logo className="size-8 rounded-[9px]" />
                  <span className="text-[15px] font-semibold">Design OS</span>
                </Link>
                <IconButton label="إغلاق" onClick={() => setDrawer(false)}>
                  <X className="size-5" />
                </IconButton>
              </div>

              <nav className="mt-7 space-y-1.5">
                {NAV.map((item) => {
                  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setDrawer(false)}
                      className={cn(
                        'flex items-center gap-3 rounded-xl px-3.5 py-3 text-[14px] transition-colors',
                        active
                          ? 'bg-brand-500/12 font-medium text-brand-400'
                          : 'text-muted hover:bg-raised hover:text-fg',
                      )}
                    >
                      {item.icon}
                      {item.label}
                    </Link>
                  );
                })}
              </nav>

              <div className="hairline-t mt-6 flex items-center justify-between pt-5">
                <span className="text-[12.5px] text-subtle">المظهر</span>
                <ThemeToggle />
              </div>
            </motion.aside>
          </div>
        ) : null}
      </AnimatePresence>

      {/* -------------------------------------------------------- account modal */}
      <Modal
        open={signOutOpen}
        onClose={() => setSignOutOpen(false)}
        title={name ? `${name}` : 'الحساب'}
        description="الخروج يمسح النسخة المحفوظة على هذا الجهاز."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setSignOutOpen(false)}>
              إلغاء
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                await signOutLocal();
                router.replace('/');
              }}
            >
              تسجيل الخروج
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-[13.5px] leading-6 text-muted">
            تأكّد من أن قائمة الإرسال فارغة قبل الخروج، وإلا فستفقد ما لم يُرسل بعد.
          </p>
          <ButtonLink href="/settings" variant="secondary" block>
            الإعدادات والتخزين
          </ButtonLink>
        </div>
      </Modal>
    </div>
  );
}

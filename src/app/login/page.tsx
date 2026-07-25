'use client';

import { Suspense, useCallback, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ThemeToggle } from '@/components/theme';
import { Logo, Send, Sparkle } from '@/components/ui/icons';
import { useToast } from '@/components/ui/toast';
import { sendMagicLink, signInWithGoogle, signInWithPassword } from '@/lib/auth';
import { hasCompletedOnboarding } from '@/lib/data/repo';
import { isSupabaseConfigured } from '@/lib/env';
import { cn } from '@/lib/utils';

type Mode = 'password' | 'magic';

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { toast } = useToast();

  const next = params.get('next') ?? '/dashboard';
  const callbackError = params.get('error');

  const [mode, setMode] = useState<Mode>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  // An error carried in the URL by the auth callback is shown until the learner
  // interacts; derived rather than copied into state.
  const error = formError ?? callbackError;

  const afterAuth = useCallback(async () => {
    // A learner who has not done the Day 1 Shock yet belongs in onboarding.
    const done = await hasCompletedOnboarding();
    router.push(done ? next : '/onboarding');
  }, [next, router]);

  const submit = useCallback(async () => {
    setFormError(null);

    if (!email.includes('@')) {
      setFormError('أدخل بريدًا إلكترونيًا صحيحًا.');
      return;
    }

    setBusy(true);

    if (mode === 'magic') {
      const result = await sendMagicLink(email, next);
      setBusy(false);
      if (!result.ok) {
        setFormError(result.error ?? 'تعذّر إرسال الرابط.');
        return;
      }
      if (result.demo) {
        await afterAuth();
        return;
      }
      setSent(true);
      toast({ tone: 'success', title: 'أرسلنا رابط الدخول', body: 'الرابط صالح لمدة ساعة.' });
      return;
    }

    const result = await signInWithPassword({ email, password });
    setBusy(false);
    if (!result.ok) {
      setFormError(result.error ?? 'تعذّر الدخول.');
      return;
    }
    await afterAuth();
  }, [mode, email, password, next, afterAuth, toast]);

  if (sent) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center"
      >
        <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-success-500/14 text-success-400">
          <Send className="size-6" />
        </div>
        <h1 className="mt-6 text-2xl leading-tight font-bold tracking-tight">تحقّق من بريدك</h1>
        <p className="mt-3 text-[14px] leading-7 text-muted">
          أرسلنا رابط دخول إلى <span dir="ltr" className="font-medium text-fg">{email}</span>. افتحه
          من نفس الجهاز.
        </p>
        <Button variant="ghost" className="mt-6" onClick={() => setSent(false)}>
          استخدام بريد آخر
        </Button>
      </motion.div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <Badge tone="brand">استوديو Design OS</Badge>
      <h1 className="mt-4 text-[clamp(1.6rem,4.6vw,2.2rem)] leading-tight font-bold tracking-tight">
        عُد إلى الاستوديو
      </h1>
      <p className="mt-2.5 text-[14px] leading-7 text-muted">
        تسليماتك ورصيدك ومواعيد المراجعة كلها في انتظارك.
      </p>

      {/* Mode switch: password vs passwordless. */}
      <div className="mt-7 grid grid-cols-2 gap-1 rounded-xl bg-sunken p-1">
        {(
          [
            ['password', 'كلمة المرور'],
            ['magic', 'رابط بالبريد'],
          ] as [Mode, string][]
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => {
              setMode(value);
              setFormError(null);
            }}
            className={cn(
              'rounded-lg py-2 text-[13px] font-medium transition-colors',
              mode === value ? 'bg-raised text-fg shadow-ambient' : 'text-subtle hover:text-fg',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <form
        className="mt-5 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div>
          <label htmlFor="email" className="text-[12.5px] font-medium text-muted">
            البريد الإلكتروني
          </label>
          <input
            id="email"
            type="email"
            dir="ltr"
            autoFocus
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            className="mt-2 h-12 w-full rounded-xl bg-raised px-4 text-start text-[15px] text-fg outline-none hairline transition-colors placeholder:text-subtle focus:ring-2 focus:ring-brand-500/40"
          />
        </div>

        {mode === 'password' ? (
          <div>
            <label htmlFor="password" className="text-[12.5px] font-medium text-muted">
              كلمة المرور
            </label>
            <input
              id="password"
              type="password"
              dir="ltr"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-2 h-12 w-full rounded-xl bg-raised px-4 text-start text-[15px] text-fg outline-none hairline transition-colors placeholder:text-subtle focus:ring-2 focus:ring-brand-500/40"
            />
          </div>
        ) : null}

        {error ? <p className="text-[12.5px] text-danger-400">{error}</p> : null}

        {!isSupabaseConfigured ? (
          <p className="rounded-xl bg-warn-500/10 px-3.5 py-3 text-[12px] leading-5 text-warn-400 ring-1 ring-inset ring-warn-500/25">
            وضع العرض: لم يتم ربط مشروع Supabase. أي بيانات ستدخلك مباشرة إلى الاستوديو محليًا.
          </p>
        ) : null}

        <Button type="submit" block size="lg" loading={busy}>
          {mode === 'magic' ? 'أرسل رابط الدخول' : 'دخول'}
        </Button>
      </form>

      <div className="my-5 flex items-center gap-3 text-[11.5px] text-subtle">
        <span className="h-px flex-1 bg-[var(--hairline)]" />
        أو
        <span className="h-px flex-1 bg-[var(--hairline)]" />
      </div>

      <Button
        variant="secondary"
        block
        size="lg"
        onClick={() => void signInWithGoogle(next)}
        icon={
          <svg viewBox="0 0 24 24" className="size-[18px]" aria-hidden>
            <path
              fill="#4285F4"
              d="M22.5 12.2c0-.8-.07-1.4-.2-2H12v3.8h5.9c-.12 1-.76 2.5-2.2 3.5l-.02.13 3.2 2.47.22.02c2-1.9 3.2-4.6 3.2-7.9z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.9 0 5.3-.95 7.1-2.6l-3.4-2.6c-.9.63-2.1 1.07-3.7 1.07-2.8 0-5.2-1.86-6.05-4.43l-.13.01-3.3 2.56-.04.12A11 11 0 0 0 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.95 14.44A6.8 6.8 0 0 1 5.6 12c0-.85.15-1.67.34-2.44l-.01-.16-3.34-2.6-.11.05A11 11 0 0 0 1 12c0 1.78.43 3.46 1.18 4.95l3.77-2.51z"
            />
            <path
              fill="#EA4335"
              d="M12 5.13c1.98 0 3.32.86 4.08 1.58l2.98-2.91C17.29 2.08 14.9 1 12 1 7.7 1 3.99 3.47 2.18 7.05l3.76 2.51C6.8 6.99 9.2 5.13 12 5.13z"
            />
          </svg>
        }
      >
        المتابعة بحساب Google
      </Button>

      <p className="mt-6 text-center text-[12.5px] text-subtle">
        لا تملك حسابًا؟{' '}
        <Link href="/onboarding" className="font-medium text-brand-400 hover:underline">
          ابدأ بمهمة ٦٠ ثانية
        </Link>
      </p>
    </motion.div>
  );
}

export default function LoginPage() {
  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden px-5 py-12">
      <div aria-hidden className="grid-bg pointer-events-none absolute inset-0 opacity-70" />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-32 end-1/4 size-[520px] rounded-full opacity-20 blur-[120px]"
        style={{ background: 'radial-gradient(circle, oklch(62% 0.215 285), transparent 70%)' }}
      />

      <div className="absolute inset-x-0 top-0 mx-auto flex h-16 max-w-3xl items-center justify-between px-5">
        <Link href="/" className="flex items-center gap-2.5">
          <Logo className="size-8 rounded-[9px]" />
          <span className="text-[15px] font-semibold tracking-tight">Design OS</span>
        </Link>
        <ThemeToggle />
      </div>

      <main id="main" className="relative w-full max-w-md">
        <Suspense
          fallback={
            <div className="grid place-items-center py-20">
              <Sparkle className="size-6 animate-pulse text-brand-400" />
            </div>
          }
        >
          <LoginForm />
        </Suspense>
      </main>
    </div>
  );
}

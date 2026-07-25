'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Logo, Sparkle, Target, Trophy } from '@/components/ui/icons';
import { DayOneShock } from '@/components/onboarding/day-one-shock';
import { useToast } from '@/components/ui/toast';
import { signUpWithPassword } from '@/lib/auth';
import { getTask, hasCompletedOnboarding } from '@/lib/data/repo';
import { DAY_ONE_TASK_ID } from '@/lib/data/content';
import { isSupabaseConfigured } from '@/lib/env';
import { metaSet } from '@/lib/offline/db';
import { cn } from '@/lib/utils';
import type { MicroTaskPayload } from '@/types/database';

type Step = 'identity' | 'account' | 'shock';

const STEP_ORDER: Step[] = ['identity', 'account', 'shock'];

const GOALS = [
  { id: 'first-job', label: 'أبحث عن أول وظيفة تصميم', icon: <Target className="size-4" /> },
  { id: 'freelance', label: 'أعمل حرًّا وأريد عملاء أفضل', icon: <Trophy className="size-4" /> },
  { id: 'switch', label: 'أنتقل إلى التصميم من مجال آخر', icon: <Sparkle className="size-4" /> },
];

export default function OnboardingPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [step, setStep] = useState<Step>('identity');
  const [fullName, setFullName] = useState('');
  const [goal, setGoal] = useState<string>('first-job');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<MicroTaskPayload | null>(null);

  /* A learner who already did the shock should not be made to repeat it. */
  useEffect(() => {
    void (async () => {
      if (await hasCompletedOnboarding()) router.replace('/dashboard');
    })();
  }, [router]);

  useEffect(() => {
    void (async () => {
      const task = await getTask(DAY_ONE_TASK_ID);
      if (task && 'variant' in task.payload) setPayload(task.payload as MicroTaskPayload);
    })();
  }, []);

  const submitAccount = useCallback(async () => {
    setError(null);

    if (!email.includes('@') || email.trim().length < 5) {
      setError('أدخل بريدًا إلكترونيًا صحيحًا.');
      return;
    }
    if (isSupabaseConfigured && password.length < 8) {
      setError('كلمة المرور ٨ أحرف على الأقل.');
      return;
    }

    setBusy(true);
    const result = await signUpWithPassword({ fullName, email, password });
    setBusy(false);

    if (!result.ok) {
      setError(result.error ?? 'تعذّر إنشاء الحساب.');
      return;
    }

    await metaSet('user.goal', goal);

    if (result.needsConfirmation) {
      // The account exists but has no session yet. The shock still runs — it is
      // recorded locally and replayed the moment the session lands.
      toast({
        tone: 'info',
        title: 'أرسلنا رسالة تأكيد',
        body: 'افتح بريدك لتفعيل الحساب. يمكنك متابعة المهمة الآن.',
        duration: 7000,
      });
    }

    setStep('shock');
  }, [email, password, fullName, goal, toast]);

  const stepIndex = STEP_ORDER.indexOf(step);

  return (
    <div className="relative min-h-dvh overflow-hidden">
      <div aria-hidden className="grid-bg pointer-events-none absolute inset-0 opacity-70" />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-32 start-1/4 size-[520px] rounded-full opacity-20 blur-[120px]"
        style={{ background: 'radial-gradient(circle, oklch(62% 0.215 285), transparent 70%)' }}
      />

      <header className="relative mx-auto flex h-16 max-w-3xl items-center justify-between px-5">
        <Link href="/" className="flex items-center gap-2.5">
          <Logo className="size-8 rounded-[9px]" />
          <span className="text-[15px] font-semibold tracking-tight">Design OS</span>
        </Link>

        {/* Progress pips — three steps, visible from the first frame. */}
        <div className="flex items-center gap-1.5" aria-label={`الخطوة ${stepIndex + 1} من 3`}>
          {STEP_ORDER.map((item, index) => (
            <span
              key={item}
              className={cn(
                'h-1.5 rounded-full transition-all duration-300',
                index <= stepIndex ? 'w-7 bg-brand-500' : 'w-3 bg-line-strong',
              )}
            />
          ))}
        </div>
      </header>

      <main
        id="main"
        className={cn(
          'relative mx-auto px-5 pb-16',
          step === 'shock' ? 'max-w-5xl pt-6' : 'max-w-md pt-10',
        )}
      >
        <AnimatePresence mode="wait">
          {/* ------------------------------------------------------- identity */}
          {step === 'identity' ? (
            <motion.div
              key="identity"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            >
              <Badge tone="brand">٦٠ ثانية حتى أول مهمة</Badge>
              <h1 className="mt-4 text-[clamp(1.6rem,4.6vw,2.2rem)] leading-tight font-bold tracking-tight">
                باسم مَن نوقّع التسليمات؟
              </h1>
              <p className="mt-2.5 text-[14px] leading-7 text-muted">
                ستُسلّم عملًا لعميل من اليوم الأول. الاسم يظهر على البريفات وعلى ملف أعمالك.
              </p>

              <form
                className="mt-8 space-y-5"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (fullName.trim().length < 2) {
                    setError('اكتب اسمك كما تريده على ملف أعمالك.');
                    return;
                  }
                  setError(null);
                  setStep('account');
                }}
              >
                <div>
                  <label htmlFor="fullName" className="text-[12.5px] font-medium text-muted">
                    الاسم
                  </label>
                  <input
                    id="fullName"
                    autoFocus
                    autoComplete="name"
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    placeholder="مثال: سارة العبدالله"
                    className="mt-2 h-12 w-full rounded-xl bg-raised px-4 text-[15px] text-fg outline-none hairline transition-colors placeholder:text-subtle focus:ring-2 focus:ring-brand-500/40"
                  />
                </div>

                <fieldset>
                  <legend className="text-[12.5px] font-medium text-muted">
                    ما الذي تريده من هذا السبرنت؟
                  </legend>
                  <div className="mt-2 space-y-2">
                    {GOALS.map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setGoal(option.id)}
                        className={cn(
                          'flex w-full items-center gap-3 rounded-xl px-4 py-3.5 text-start text-[13.5px] transition-all',
                          goal === option.id
                            ? 'bg-brand-500/12 font-medium text-brand-400 ring-1 ring-inset ring-brand-500/35'
                            : 'bg-raised text-muted hairline hover:text-fg',
                        )}
                      >
                        <span
                          className={cn(
                            'grid size-8 place-items-center rounded-lg',
                            goal === option.id ? 'bg-brand-500/18' : 'bg-sunken',
                          )}
                        >
                          {option.icon}
                        </span>
                        {option.label}
                      </button>
                    ))}
                  </div>
                </fieldset>

                {error ? <p className="text-[12.5px] text-danger-400">{error}</p> : null}

                <Button type="submit" block size="lg">
                  متابعة
                </Button>
              </form>

              <p className="mt-6 text-center text-[12.5px] text-subtle">
                لديك حساب؟{' '}
                <Link href="/login" className="font-medium text-brand-400 hover:underline">
                  الدخول
                </Link>
              </p>
            </motion.div>
          ) : null}

          {/* -------------------------------------------------------- account */}
          {step === 'account' ? (
            <motion.div
              key="account"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            >
              <Badge tone="credit" icon={<Sparkle className="size-3.5" />}>
                ١٠٠ كريدت ترحيبي
              </Badge>
              <h1 className="mt-4 text-[clamp(1.6rem,4.6vw,2.2rem)] leading-tight font-bold tracking-tight">
                {`أهلًا ${fullName.trim().split(' ')[0] ?? ''}. حساب واحد وننتهي.`}
              </h1>
              <p className="mt-2.5 text-[14px] leading-7 text-muted">
                نحتاج البريد لحفظ تسليماتك ولإرسال موعد جلسة النقد المباشرة.
              </p>

              <form
                className="mt-8 space-y-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  void submitAccount();
                }}
              >
                <div>
                  <label htmlFor="email" className="text-[12.5px] font-medium text-muted">
                    البريد الإلكتروني
                  </label>
                  <input
                    id="email"
                    type="email"
                    autoFocus
                    dir="ltr"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@example.com"
                    className="mt-2 h-12 w-full rounded-xl bg-raised px-4 text-start text-[15px] text-fg outline-none hairline transition-colors placeholder:text-subtle focus:ring-2 focus:ring-brand-500/40"
                  />
                </div>

                <div>
                  <label htmlFor="password" className="text-[12.5px] font-medium text-muted">
                    كلمة المرور
                  </label>
                  <input
                    id="password"
                    type="password"
                    dir="ltr"
                    autoComplete="new-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="٨ أحرف على الأقل"
                    className="mt-2 h-12 w-full rounded-xl bg-raised px-4 text-start text-[15px] text-fg outline-none hairline transition-colors placeholder:text-subtle focus:ring-2 focus:ring-brand-500/40"
                  />
                </div>

                {error ? <p className="text-[12.5px] text-danger-400">{error}</p> : null}

                {!isSupabaseConfigured ? (
                  <p className="rounded-xl bg-warn-500/10 px-3.5 py-3 text-[12px] leading-5 text-warn-400 ring-1 ring-inset ring-warn-500/25">
                    وضع العرض: لم يتم ربط مشروع Supabase، لذا سيُحفظ تقدّمك على هذا الجهاز فقط.
                  </p>
                ) : null}

                <Button type="submit" block size="lg" loading={busy}>
                  إنشاء الحساب والبدء
                </Button>

                <button
                  type="button"
                  onClick={() => setStep('identity')}
                  className="w-full text-center text-[12.5px] text-subtle transition-colors hover:text-fg"
                >
                  رجوع
                </button>
              </form>
            </motion.div>
          ) : null}

          {/* ---------------------------------------------------------- shock */}
          {step === 'shock' ? (
            <motion.div
              key="shock"
              initial={{ opacity: 0, scale: 0.985 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            >
              {payload ? (
                <DayOneShock
                  taskId={DAY_ONE_TASK_ID}
                  payload={payload}
                  onDone={() => router.push('/dashboard')}
                />
              ) : (
                <div className="grid place-items-center py-24">
                  <div className="size-8 animate-spin rounded-full border-2 border-brand-400 border-t-transparent" />
                </div>
              )}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </main>
    </div>
  );
}

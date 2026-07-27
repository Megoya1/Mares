'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Check, Clock, Coin, Layers, Logo, Sparkle } from '@/components/ui/icons';
import { DayOneShock } from '@/components/onboarding/day-one-shock';
import { useToast } from '@/components/ui/toast';
import { signUpWithPassword } from '@/lib/auth';
import { hasCompletedOnboarding, setActiveTrack } from '@/lib/data/repo';
import { saveProfile } from '@/lib/data/profile';
import { TRACKS, TRACK_ORDER, TOTAL_CREDITS_BY_TRACK, type TrackSlug } from '@/lib/data/curriculum';
import { shockTaskFor } from '@/lib/data/shocks';
import { isSupabaseConfigured } from '@/lib/env';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

type Step = 'identity' | 'track' | 'account' | 'shock';

const STEP_ORDER: Step[] = ['identity', 'track', 'account', 'shock'];

export default function OnboardingPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [step, setStep] = useState<Step>('identity');
  const [fullName, setFullName] = useState('');
  const [track, setTrack] = useState<TrackSlug>('foundations');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /* A learner who already did the shock should not be made to repeat it. */
  useEffect(() => {
    void (async () => {
      if (await hasCompletedOnboarding()) router.replace('/dashboard');
    })();
  }, [router]);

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

    await setActiveTrack(track);

    // Seed the profile from what was just typed, so /profile opens filled in
    // rather than asking for the name a second time.
    await saveProfile({ full_name: fullName.trim() || null });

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
  }, [email, password, fullName, track, toast]);

  const stepIndex = STEP_ORDER.indexOf(step);
  const shock = shockTaskFor(track);
  const firstName = fullName.trim().split(' ')[0] ?? '';

  return (
    <div className="relative min-h-dvh overflow-hidden">
      <div aria-hidden className="grid-bg pointer-events-none absolute inset-0 opacity-70" />

      <header className="relative mx-auto flex h-16 max-w-4xl items-center justify-between px-5">
        <Link href="/" className="flex items-center gap-2.5">
          <Logo className="size-8 rounded-[9px]" />
          <span className="latin text-[15px] font-semibold">Design OS</span>
        </Link>

        {/* Progress pips — four steps, visible from the first frame. */}
        <div className="flex items-center gap-1.5" aria-label={`الخطوة ${stepIndex + 1} من 4`}>
          {STEP_ORDER.map((item, index) => (
            <span
              key={item}
              className={cn(
                'h-1 rounded-full transition-all duration-300',
                index <= stepIndex ? 'w-7 bg-accent' : 'w-3 bg-line-strong',
              )}
            />
          ))}
        </div>
      </header>

      <main
        id="main"
        className={cn(
          'relative mx-auto px-5 pb-16',
          step === 'shock' ? 'max-w-5xl pt-6' : step === 'track' ? 'max-w-3xl pt-10' : 'max-w-md pt-10',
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
              <Badge tone="accent">٦٠ ثانية حتى أول مهمة</Badge>
              <h1 className="display-2 mt-4">باسم مَن نوقّع التسليمات؟</h1>
              <p className="measure mt-3 text-[14.5px] leading-[1.85] text-muted">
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
                  setStep('track');
                }}
              >
                <div>
                  <label htmlFor="fullName" className="overline">
                    الاسم
                  </label>
                  <input
                    id="fullName"
                    autoFocus
                    autoComplete="name"
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    placeholder="مثال: سارة العبدالله"
                    className="mt-2 h-12 w-full rounded-xl bg-raised px-4 text-[15px] text-fg outline-none hairline transition-colors placeholder:text-subtle focus:ring-2 focus:ring-accent/40"
                  />
                </div>

                {error ? <p className="text-[12.5px] text-danger-400">{error}</p> : null}

                <Button type="submit" block size="lg">
                  متابعة
                </Button>
              </form>

              <p className="mt-6 text-center text-[12.5px] text-subtle">
                لديك حساب؟{' '}
                <Link href="/login" className="font-medium text-accent-ink hover:underline">
                  الدخول
                </Link>
              </p>
            </motion.div>
          ) : null}

          {/* ---------------------------------------------------------- track */}
          {step === 'track' ? (
            <motion.div
              key="track"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            >
              <Badge tone="neutral">
                <Layers className="size-3.5" />
                ثلاثة مسارات · ١٤ يومًا لكل مسار
              </Badge>
              <h1 className="display-2 mt-4">{firstName ? `من أين تبدأ، ${firstName}؟` : 'من أين تبدأ؟'}</h1>
              <p className="measure mt-3 text-[14.5px] leading-[1.85] text-muted">
                يمكنك إكمال المسارات الثلاثة لاحقًا. ابدأ بما يخدم عملك القادم — والأسس هي الأساس
                لما بعدها.
              </p>

              <div className="mt-8 grid gap-3">
                {TRACK_ORDER.map((slug, index) => {
                  const meta = TRACKS[slug];
                  const selected = track === slug;
                  const prereq = meta.prerequisite ? TRACKS[meta.prerequisite].title : null;

                  return (
                    <button
                      key={slug}
                      type="button"
                      onClick={() => setTrack(slug)}
                      className={cn(
                        'group relative overflow-hidden rounded-[var(--radius-card)] p-5 text-start transition-all duration-200',
                        selected
                          ? 'bg-surface ring-2 ring-accent shadow-ambient'
                          : 'bg-surface/60 hairline hover:bg-surface',
                      )}
                    >
                      <span
                        aria-hidden
                        className="numeral-xl pointer-events-none absolute -top-3 end-4 select-none"
                      >
                        {String(index + 1).padStart(2, '0')}
                      </span>

                      <span className="relative flex items-start gap-3.5">
                        <span
                          className={cn(
                            'mt-0.5 grid size-5 shrink-0 place-items-center rounded-full transition-colors',
                            selected
                              ? 'bg-accent text-accent-on'
                              : 'bg-sunken ring-1 ring-inset ring-[var(--hairline)]',
                          )}
                        >
                          {selected ? <Check className="size-3" /> : null}
                        </span>

                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="title text-[16px]">{meta.title}</span>
                            {prereq ? (
                              <Badge tone="neutral">يُفضّل بعد {prereq}</Badge>
                            ) : (
                              <Badge tone="accent">ابدأ هنا</Badge>
                            )}
                          </span>
                          <span className="mt-1 block text-[12px] text-subtle">{meta.subtitle}</span>
                          <span className="measure mt-2.5 block text-[13px] leading-[1.8] text-muted">
                            {meta.description}
                          </span>

                          <span className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11.5px] text-subtle">
                            <span className="flex items-center gap-1.5">
                              <Layers className="size-3.5" />
                              <span className="num">14</span> مهمة
                            </span>
                            <span className="flex items-center gap-1.5">
                              <Coin className="size-3.5" />
                              <span className="num">
                                {formatNumber(TOTAL_CREDITS_BY_TRACK[slug])}
                              </span>{' '}
                              كريدت
                            </span>
                            <span className="flex items-center gap-1.5">
                              <Clock className="size-3.5" />
                              صعوبة <span className="num">{meta.difficulty}</span>/5
                            </span>
                          </span>
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-7 flex items-center gap-3">
                <Button size="lg" className="flex-1" onClick={() => setStep('account')}>
                  اخترتُ {TRACKS[track].title}
                </Button>
                <Button size="lg" variant="ghost" onClick={() => setStep('identity')}>
                  رجوع
                </Button>
              </div>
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
              <h1 className="display-2 mt-4">حساب واحد وننتهي.</h1>
              <p className="measure mt-3 text-[14.5px] leading-[1.85] text-muted">
                نحتاج البريد لحفظ تسليماتك ولإرسال موعد جلسة النقد المباشرة مع {' '}
                <span className="font-medium text-fg">ماجد أحمد</span>.
              </p>

              <form
                className="mt-8 space-y-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  void submitAccount();
                }}
              >
                <div>
                  <label htmlFor="email" className="overline">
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
                    className="mt-2 h-12 w-full rounded-xl bg-raised px-4 text-start text-[15px] text-fg outline-none hairline transition-colors placeholder:text-subtle focus:ring-2 focus:ring-accent/40"
                  />
                </div>

                <div>
                  <label htmlFor="password" className="overline">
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
                    className="mt-2 h-12 w-full rounded-xl bg-raised px-4 text-start text-[15px] text-fg outline-none hairline transition-colors placeholder:text-subtle focus:ring-2 focus:ring-accent/40"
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
                  onClick={() => setStep('track')}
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
              <DayOneShock
                taskId={shock.id}
                payload={shock.payload}
                trackTitle={shock.trackTitle}
                onDone={() => router.push('/dashboard')}
              />
            </motion.div>
          ) : null}
        </AnimatePresence>
      </main>
    </div>
  );
}

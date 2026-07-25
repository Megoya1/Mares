import Link from 'next/link';
import { ButtonLink } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ThemeToggle } from '@/components/theme';
import {
  Bolt,
  Calendar,
  CloudOff,
  Coin,
  FileText,
  Layers,
  Logo,
  Target,
  Trophy,
  Users,
} from '@/components/ui/icons';

const PILLARS = [
  {
    icon: <FileText className="size-5" />,
    title: 'بريفات، لا محاضرات',
    body: 'تستلم بريف عميل بنبرته وقيوده ومواعيده. الشرح موجود — لكنه مقفل خلف طلبك له، لا مفروض عليك.',
  },
  {
    icon: <Users className="size-5" />,
    title: 'مدير فني يراجع عملك',
    body: 'جلسة نقد مباشرة كل أسبوع. عملك على الشاشة أمام الدفعة، وأنت تدافع عن قراراتك.',
  },
  {
    icon: <Trophy className="size-5" />,
    title: 'مخرَج قابل للتوظيف',
    body: 'بعد ١٤ يومًا لديك دراسة حالة مصدَّرة PDF ورابط عام — لا شهادة حضور.',
  },
];

const FEATURES = [
  {
    icon: <Calendar className="size-[18px]" />,
    title: 'متتبّع سبرنت ١٤ يومًا',
    body: 'يوم واحد يُفتح كل يوم. لا قوائم لا نهائية تُترك في منتصفها.',
  },
  {
    icon: <Coin className="size-[18px]" />,
    title: 'اقتصاد كريدت',
    body: 'تُنجز فتكسب، وتصرف على شرح الأداة عند الحاجة فقط.',
  },
  {
    icon: <CloudOff className="size-[18px]" />,
    title: 'يعمل بلا إنترنت',
    body: 'البريفات والمهام محفوظة على جهازك، والملفات تُرسل تلقائيًا عند عودة الشبكة.',
  },
  {
    icon: <Bolt className="size-[18px]" />,
    title: 'تدقيق آلي فوري',
    body: 'فحص بنيوي لتسليمك — محاذاة، مسافات، تباين — قبل أن يراه المدير الفني.',
  },
  {
    icon: <Layers className="size-[18px]" />,
    title: 'مشروع عميل واحد متصل',
    body: 'كل يوم يبني على الذي قبله. تخرج بمشروع، لا بـ ١٤ تمرينًا متفرقًا.',
  },
  {
    icon: <Target className="size-[18px]" />,
    title: 'معايير قبول واضحة',
    body: 'كل مهمة معها قائمة تحقّق. تعرف متى انتهيت، لا تخمّن.',
  },
];

export default function LandingPage() {
  return (
    <div className="relative min-h-dvh overflow-hidden">
      {/* Ambient brand glow, anchored to the inline-start (right in RTL). */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 start-[-10%] size-[560px] rounded-full opacity-[0.22] blur-[120px]"
        style={{ background: 'radial-gradient(circle, oklch(62% 0.215 285), transparent 70%)' }}
      />
      <div aria-hidden className="grid-bg pointer-events-none absolute inset-0 opacity-60" />

      {/* ------------------------------------------------------------ header */}
      <header className="glass-flat sticky top-0 z-40 border-b border-[var(--hairline)]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5">
          <Link href="/" className="flex items-center gap-2.5">
            <Logo className="size-8 rounded-[9px]" />
            <span className="text-[15px] font-semibold tracking-tight">Design OS</span>
          </Link>

          <nav className="hidden items-center gap-1 text-[13.5px] text-muted md:flex">
            <a href="#how" className="rounded-lg px-3 py-2 transition-colors hover:text-fg">
              كيف يعمل
            </a>
            <a href="#features" className="rounded-lg px-3 py-2 transition-colors hover:text-fg">
              المزايا
            </a>
            <a href="#sprint" className="rounded-lg px-3 py-2 transition-colors hover:text-fg">
              السبرنت
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <ButtonLink href="/login" size="sm" variant="secondary" className="hidden sm:inline-flex">
              دخول
            </ButtonLink>
            <ButtonLink href="/onboarding" size="sm">
              ابدأ الآن
            </ButtonLink>
          </div>
        </div>
      </header>

      <main id="main" className="relative mx-auto max-w-6xl px-5">
        {/* -------------------------------------------------------------- hero */}
        <section className="grid items-center gap-12 py-16 md:grid-cols-[1.05fr_0.95fr] md:py-24">
          <div>
            <Badge tone="brand" icon={<Bolt className="size-3.5" />}>
              EdTech 3.0 · محاكي وكالة تصميم
            </Badge>

            <h1 className="mt-5 text-[clamp(2.1rem,5.6vw,3.6rem)] leading-[1.18] font-bold tracking-tight">
              لا تتعلّم التصميم.
              <br />
              <span className="text-gradient">اعمل كمصمم من اليوم الأول.</span>
            </h1>

            <p className="mt-5 max-w-xl text-[15.5px] leading-8 text-muted">
              أربعة عشر يومًا داخل استوديو. عميل حقيقي، بريف بقيود، موعد تسليم، ومديرة فنية تراجع
              عملك أمام الدفعة. الشرح متاح عند الطلب — لكن التسليم مسؤوليتك.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <ButtonLink href="/onboarding" size="lg" className="glow-brand">
                جرّب مهمة الـ ٦٠ ثانية
              </ButtonLink>
              <ButtonLink href="/login" size="lg" variant="outline">
                لديّ حساب
              </ButtonLink>
            </div>

            <dl className="mt-10 flex flex-wrap gap-x-8 gap-y-4">
              {[
                { value: '14', label: 'يومًا' },
                { value: '15', label: 'مهمة تسليم' },
                { value: '2', label: 'جلسة نقد مباشرة' },
                { value: '1', label: 'ملف أعمال' },
              ].map((item) => (
                <div key={item.label}>
                  <dt className="text-[11.5px] text-subtle">{item.label}</dt>
                  <dd className="num text-2xl font-semibold text-fg">{item.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Day-1 teaser: the actual product moment, not a stock illustration. */}
          <div className="relative">
            <div className="panel relative overflow-hidden p-5 shadow-lifted">
              <div className="flex items-center justify-between gap-3">
                <Badge tone="credit" dot>
                  اليوم الأول · ٦٠ ثانية
                </Badge>
                <span className="num text-[11.5px] text-subtle">00:60</span>
              </div>

              <p className="mt-4 text-[14px] leading-6 font-medium text-fg">
                أي عنصر يكسر المحاذاة في هذه الشاشة؟
              </p>

              {/* Miniature of the real micro-task canvas. */}
              <div className="dot-bg mt-4 rounded-xl bg-sunken p-4">
                <div className="space-y-2.5">
                  <div className="h-3 w-24 rounded-full bg-brand-500/35" />
                  <div className="h-5 w-11/12 rounded-md bg-fg/12" />
                  <div className="h-3 w-4/5 rounded-full bg-fg/8" />
                  <div className="flex gap-2 pt-1">
                    <div className="h-10 flex-1 rounded-lg bg-fg/8" />
                    <div className="h-10 w-24 rounded-lg bg-fg/8" />
                  </div>
                  {/* The offset element — mirrors the seeded answer. */}
                  <div className="relative pt-1">
                    <div className="me-4 h-9 rounded-lg bg-credit-500/70 ring-2 ring-credit-400/60" />
                    <span className="absolute -top-1 start-0 h-[calc(100%+8px)] w-px bg-credit-400/70" />
                  </div>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2">
                {['العنوان الرئيسي', 'النص التعريفي', 'بطاقة السعر', 'زر الإجراء'].map((label, i) => (
                  <div
                    key={label}
                    className={
                      i === 3
                        ? 'rounded-lg bg-brand-500/12 px-3 py-2 text-[12.5px] font-medium text-brand-400 ring-1 ring-inset ring-brand-500/30'
                        : 'rounded-lg bg-raised px-3 py-2 text-[12.5px] text-muted'
                    }
                  >
                    {label}
                  </div>
                ))}
              </div>

              <p className="mt-4 text-[12px] leading-5 text-subtle">
                هذه أول شاشة يراها المتدرب بعد التسجيل. لا فيديو ترحيبي، لا جولة تعريفية — مهمة.
              </p>
            </div>

            <div
              aria-hidden
              className="absolute -bottom-6 -start-6 -z-10 size-40 rounded-full opacity-30 blur-3xl"
              style={{ background: 'radial-gradient(circle, oklch(76% 0.16 78), transparent 70%)' }}
            />
          </div>
        </section>

        {/* --------------------------------------------------------- pillars */}
        <section id="how" className="scroll-mt-20 py-14">
          <h2 className="text-[clamp(1.5rem,3.4vw,2.1rem)] leading-tight font-bold tracking-tight">
            ثلاثة أشياء تجعله مختلفًا
          </h2>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {PILLARS.map((pillar) => (
              <div key={pillar.title} className="panel p-5">
                <span className="grid size-10 place-items-center rounded-xl bg-brand-500/12 text-brand-400">
                  {pillar.icon}
                </span>
                <h3 className="mt-4 text-[15px] font-semibold text-fg">{pillar.title}</h3>
                <p className="mt-2 text-[13.5px] leading-6 text-muted">{pillar.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ------------------------------------------------------ comparison */}
        <section id="sprint" className="scroll-mt-20 py-14">
          <div className="panel overflow-hidden">
            <div className="grid md:grid-cols-2">
              <div className="p-6 md:p-8">
                <Badge tone="danger">الطريقة القديمة</Badge>
                <ul className="mt-5 space-y-3 text-[13.5px] leading-6 text-muted">
                  {[
                    '٤٠ ساعة فيديو تُشاهد ولا تُطبَّق',
                    'تمارين بلا عميل وبلا قيود',
                    'لا أحد يراجع عملك',
                    'شهادة PDF لا يسأل عنها أحد',
                  ].map((item) => (
                    <li key={item} className="flex gap-2.5">
                      <span className="mt-2 size-1.5 shrink-0 rounded-full bg-danger-400/70" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="relative bg-sunken p-6 md:p-8">
                <span
                  aria-hidden
                  className="absolute inset-y-0 start-0 hidden w-px bg-[var(--hairline)] md:block"
                />
                <Badge tone="success">Design OS</Badge>
                <ul className="mt-5 space-y-3 text-[13.5px] leading-6 text-fg/90">
                  {[
                    'بريف واحد كل يوم بموعد تسليم',
                    'عميل بشخصية وميزانية وقيود',
                    'مديرة فنية تنقد عملك مباشرة',
                    'دراسة حالة ترسلها لمن يوظّف',
                  ].map((item) => (
                    <li key={item} className="flex gap-2.5">
                      <span className="mt-2 size-1.5 shrink-0 rounded-full bg-success-400" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* --------------------------------------------------------- features */}
        <section id="features" className="scroll-mt-20 py-14">
          <h2 className="text-[clamp(1.5rem,3.4vw,2.1rem)] leading-tight font-bold tracking-tight">
            نظام تشغيل، لا منصة كورسات
          </h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => (
              <div key={feature.title} className="panel p-5">
                <div className="flex items-center gap-3">
                  <span className="grid size-9 place-items-center rounded-xl bg-raised text-brand-400">
                    {feature.icon}
                  </span>
                  <h3 className="text-[14px] font-semibold text-fg">{feature.title}</h3>
                </div>
                <p className="mt-3 text-[13px] leading-6 text-muted">{feature.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* -------------------------------------------------------------- cta */}
        <section className="py-16">
          <div className="panel relative overflow-hidden px-6 py-12 text-center md:px-12">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-0 h-40 opacity-30 blur-3xl"
              style={{ background: 'radial-gradient(ellipse at top, oklch(62% 0.215 285), transparent 70%)' }}
            />
            <h2 className="relative text-[clamp(1.6rem,4vw,2.4rem)] leading-tight font-bold tracking-tight">
              الدفعة القادمة تبدأ بمهمة، لا بمحاضرة.
            </h2>
            <p className="relative mx-auto mt-4 max-w-lg text-[14.5px] leading-7 text-muted">
              سجّل، وستكون داخل أول مهمة بعد أقل من دقيقة. إن لم تعجبك الطريقة، ستعرف ذلك في ٦٠
              ثانية بدل ٦ أسابيع.
            </p>
            <div className="relative mt-8 flex justify-center">
              <ButtonLink href="/onboarding" size="lg" className="glow-brand">
                ابدأ مهمة اليوم الأول
              </ButtonLink>
            </div>
          </div>
        </section>
      </main>

      <footer className="hairline-t mt-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 text-[12.5px] text-subtle sm:flex-row">
          <div className="flex items-center gap-2.5">
            <Logo className="size-6 rounded-[7px]" />
            <span>Design OS · استوديو التدريب المهني</span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/login" className="transition-colors hover:text-fg">
              دخول
            </Link>
            <Link href="/offline" className="transition-colors hover:text-fg">
              وضع عدم الاتصال
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

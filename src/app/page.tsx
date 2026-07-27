import Link from 'next/link';
import { ButtonLink } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ThemeToggle } from '@/components/theme';
import {
  ArrowNext,
  Bolt,
  Check,
  Coin,
  Layers,
  Logo,
  Play,
  Target,
  Users,
  Video,
} from '@/components/ui/icons';
import { ART_DIRECTOR, TRACKS, TRACK_ORDER, TOTAL_CREDITS_BY_TRACK } from '@/lib/data/curriculum';
import { MONTHLY_CREDITS, PLANS, formatPrice } from '@/lib/data/catalogue';
import { formatNumber } from '@/lib/format';

/**
 * Landing page.
 *
 * Rebuilt as an editorial layout rather than a feature grid. The previous version
 * was a competent SaaS template — glow, grid background, three pillars, six
 * feature cards — and that is the problem: a page selling design instruction
 * argues against itself if it looks like every other page. So it now runs on the
 * same rules as the studio's design system: rules and space instead of nested
 * cards, one display face at large sizes, oversized numerals as furniture, and
 * a single saturated colour used sparingly.
 *
 * It also has to sell. The order is deliberate — prove the claim with a free
 * 60-second task, name the person who will critique your work, show the three
 * tracks, then state the price. Price before proof asks for money from someone
 * with no reason to believe yet.
 */

const monthly = formatPrice(PLANS.monthly.price_minor);

const STEPS = [
  {
    n: '01',
    title: 'بريف عميل، لا محاضرة',
    body: 'تستلم تكليفًا بنبرة عميل حقيقي وقيوده وموعده، مع ثلاثة سيناريوهات تختار واحدًا منها. لا فيديو تشاهده ثم تنساه.',
  },
  {
    n: '02',
    title: 'تسلّم، ثم يُنقد عملك',
    body: `تدقيق آلي فوري على البنية — محاذاة ومسافات وتباين — ثم نقد مكتوب من ${ART_DIRECTOR.name} وتقييم من ١٠٠.`,
  },
  {
    n: '03',
    title: 'تخرج بعمل يُعرض',
    body: 'دراسة حالة مصدَّرة PDF ورابط عام تُرسله لمن يوظّف. لا شهادة حضور، ولا صورة إتمام دورة.',
  },
];

const INCLUDED = [
  { icon: <Video className="size-3.5" />, label: 'فيديو شرح الأداة مع كل تحدٍّ — داخل سعره، لا رسوم إضافية' },
  { icon: <Bolt className="size-3.5" />, label: 'تدقيق آلي على كل تسليم قبل أن يراه المدير الفني' },
  { icon: <Users className="size-3.5" />, label: 'جلسات نقد مباشرة أسبوعية، وإعاداتها' },
  { icon: <Target className="size-3.5" />, label: 'يوم واحد يُفتح كل يوم — سبرنت لا قائمة مهام' },
];

export default function LandingPage() {
  return (
    <div className="min-h-dvh">
      {/* --------------------------------------------------------------- nav */}
      <header className="glass-flat sticky top-0 z-40 border-b border-[var(--hairline)]">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-5">
          <Link href="/" className="flex items-center gap-2.5">
            <Logo className="size-8 rounded-[9px]" />
            <span className="text-[15px] font-semibold">Design OS</span>
          </Link>

          <nav className="mx-4 hidden items-center gap-6 text-[13px] text-muted md:flex">
            <a href="#tracks" className="transition-colors hover:text-fg">
              المسارات
            </a>
            <a href="#how" className="transition-colors hover:text-fg">
              كيف يعمل
            </a>
            <Link href="/pricing" className="transition-colors hover:text-fg">
              الأسعار
            </Link>
          </nav>

          <div className="ms-auto flex items-center gap-2">
            <ThemeToggle />
            <ButtonLink href="/login" size="sm" variant="ghost">
              دخول
            </ButtonLink>
            <ButtonLink href="/onboarding" size="sm">
              ابدأ مجانًا
            </ButtonLink>
          </div>
        </div>
      </header>

      <main>
        {/* ------------------------------------------------------------- hero */}
        <section className="relative">
          {/* A single alignment guide, the same device the curriculum teaches. */}
          <div
            aria-hidden
            className="guide pointer-events-none absolute inset-y-0 end-[18%] hidden lg:block"
          />

          <div className="mx-auto max-w-6xl px-5 pt-20 pb-16 sm:pt-28">
            <Badge tone="accent" dot>
              الدفعة الأولى · {ART_DIRECTOR.role}
            </Badge>

            <h1 className="display-1 mt-6 max-w-[24ch]">
              لا تتعلّم التصميم.
              <br />
              اعمل به أربعة عشر يومًا.
            </h1>

            <p className="measure mt-6 text-[16px] leading-[1.85] text-muted">
              استوديو تدريب يعمل كوكالة: بريف عميل كل يوم، تسليم بموعد، ونقد مباشر من مدير فني
              بخمسٍ وعشرين سنة خبرة. تدفع مقابل التحدي، وما تكسبه هو اجتيازه — تقييم موثّق وعمل
              تعرضه، لا رصيد يُعاد إليك.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-3">
              <ButtonLink href="/onboarding" size="lg" icon={<Play className="size-4" />}>
                جرّب مهمة الستين ثانية
              </ButtonLink>
              <ButtonLink href="/pricing" size="lg" variant="outline">
                الأسعار
              </ButtonLink>
            </div>

            <p className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12.5px] text-subtle">
              {['بلا بطاقة', 'أول تحدٍّ مجاني بالكامل', 'بالعربية، من اليمين إلى اليسار'].map(
                (item) => (
                  <span key={item} className="flex items-center gap-1.5">
                    <Check className="size-3.5 text-success-400" />
                    {item}
                  </span>
                ),
              )}
            </p>
          </div>
        </section>

        {/* -------------------------------------------------------- the hook */}
        <section className="hairline-t">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 lg:grid-cols-[1.1fr_1fr] lg:items-center">
            <div>
              <p className="overline">قبل أن تسجّل</p>
              <h2 className="display-2 mt-3">ستون ثانية تكشف عينك</h2>
              <p className="measure mt-4 text-[14.5px] leading-[1.85] text-muted">
                مهمة واحدة، مؤقّت واحد: أمامك تصميم فيه خلل واحد. جدُه. لا تسجيل ولا بطاقة — ثم
                نخبرك أين وقعت بين كل من جرّبها، ولماذا الجواب هو ما هو.
              </p>
              <ButtonLink
                href="/onboarding"
                size="md"
                className="mt-6"
                trailing={<ArrowNext className="size-4" />}
              >
                ابدأ المؤقّت
              </ButtonLink>
            </div>

            {/*
              A still of the task itself rather than a stock illustration, built
              from the same tokens as the real screen — including the misaligned
              button that is the actual answer. What is shown is what is shipped.
            */}
            <div aria-hidden>
              <div className="panel dot-bg relative overflow-hidden p-6">
                <div className="flex items-center justify-between">
                  <span className="overline">اليوم صفر</span>
                  <span className="num rounded-full bg-accent px-2.5 py-1 text-[11px] font-bold text-accent-on">
                    60
                  </span>
                </div>

                <div className="mt-5 space-y-3">
                  <div className="h-2.5 w-2/5 rounded-full bg-fg/12" />
                  <div className="h-7 w-4/5 rounded-md bg-fg/18" />
                  <div className="h-2.5 w-3/5 rounded-full bg-fg/10" />
                </div>

                <div className="mt-7 ms-[11%] h-9 w-36 rounded-lg bg-action" />

                <div className="hairline-t mt-7 flex items-center gap-2.5 pt-4">
                  <span className="grid size-7 place-items-center rounded-full bg-accent-wash text-[11px] font-bold text-accent-ink">
                    {ART_DIRECTOR.initial}
                  </span>
                  <span className="text-[11.5px] text-subtle">
                    {ART_DIRECTOR.name} · {ART_DIRECTOR.role}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------------ steps */}
        <section id="how" className="hairline-t">
          <div className="mx-auto max-w-6xl px-5 py-16">
            <p className="overline">كيف يعمل</p>
            <h2 className="display-2 mt-3">دورة واحدة، أربعة عشر مرة</h2>

            <div className="mt-10 grid gap-x-8 gap-y-10 sm:grid-cols-3">
              {STEPS.map((step) => (
                <div key={step.n} className="hairline-t relative overflow-hidden pt-6">
                  <span aria-hidden className="numeral-xl pointer-events-none absolute -top-3 end-0">
                    {step.n}
                  </span>
                  <h3 className="title relative">{step.title}</h3>
                  <p className="measure-tight relative mt-2.5 text-[13.5px] leading-[1.85] text-muted">
                    {step.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ----------------------------------------------------------- tracks */}
        <section id="tracks" className="hairline-t">
          <div className="mx-auto max-w-6xl px-5 py-16">
            <p className="overline">المسارات</p>
            <h2 className="display-2 mt-3">ثلاثة مسارات · اثنان وأربعون تحديًا</h2>
            <p className="measure mt-4 text-[14.5px] leading-[1.85] text-muted">
              كل مسار أربعة عشر يومًا، بمنهج مكتوب يومًا بيوم. ابدأ من الأسس، أو اقفز إلى الأداة إن
              كانت عينك مدرَّبة أصلًا.
            </p>

            <div className="mt-10">
              {TRACK_ORDER.map((slug, index) => {
                const meta = TRACKS[slug];
                return (
                  <article key={slug} className="hairline-t relative overflow-hidden py-8">
                    <span
                      aria-hidden
                      className="numeral-xl pointer-events-none absolute -top-4 end-0 select-none"
                    >
                      {String(index + 1).padStart(2, '0')}
                    </span>

                    <div className="relative grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h3 className="display-3">{meta.title}</h3>
                          {meta.prerequisite ? (
                            <Badge tone="neutral">
                              يُنصح بعد {TRACKS[meta.prerequisite].title}
                            </Badge>
                          ) : (
                            <Badge tone="accent">ابدأ من هنا</Badge>
                          )}
                        </div>

                        <p className="mt-2 text-[13px] text-subtle">{meta.subtitle}</p>
                        <p className="measure mt-4 text-[13.5px] leading-[1.85] text-muted">
                          {meta.description}
                        </p>
                      </div>

                      <dl className="flex shrink-0 gap-8">
                        <div>
                          <dt className="overline">تحديات</dt>
                          <dd className="num mt-1.5 text-xl font-semibold">14</dd>
                        </div>
                        <div>
                          <dt className="overline">كريدت</dt>
                          <dd className="num mt-1.5 text-xl font-semibold text-credit-400">
                            {formatNumber(TOTAL_CREDITS_BY_TRACK[slug])}
                          </dd>
                        </div>
                        <div>
                          <dt className="overline">الصعوبة</dt>
                          <dd className="mt-2 flex gap-1">
                            {[1, 2, 3, 4].map((level) => (
                              <span
                                key={level}
                                className={
                                  level <= meta.difficulty
                                    ? 'h-4 w-1 rounded-full bg-accent'
                                    : 'h-4 w-1 rounded-full bg-line-strong'
                                }
                              />
                            ))}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* -------------------------------------------------------- director */}
        <section className="hairline-t">
          <div className="mx-auto grid max-w-6xl gap-8 px-5 py-16 lg:grid-cols-[auto_1fr] lg:items-start">
            <div className="flex items-center gap-4 lg:flex-col lg:items-start">
              <span className="grid size-20 shrink-0 place-items-center rounded-2xl bg-accent-wash text-3xl font-semibold text-accent-ink ring-1 ring-inset ring-accent/25">
                {ART_DIRECTOR.initial}
              </span>
              <div className="lg:mt-4">
                <p className="text-[15px] font-semibold">{ART_DIRECTOR.name}</p>
                <p className="mt-1 text-[12.5px] text-subtle">{ART_DIRECTOR.role}</p>
              </div>
            </div>

            <div>
              <p className="overline">من يراجع عملك</p>
              <blockquote className="measure mt-4 text-[17px] leading-[1.8] font-medium text-fg">
                «المشكلة ليست أن المتدرب لا يعرف الأدوات. المشكلة أن أحدًا لم يقل له إن هذا التصميم
                لا يعمل، ولماذا. نقد صادق مرة واحدة يعلّم أكثر من عشر دورات.»
              </blockquote>
              <p className="measure mt-5 text-[13px] leading-[1.85] text-muted">
                كل تسليم يقرأه {ART_DIRECTOR.name} بنفسه، ويكتب عليه ملاحظة قابلة للتنفيذ: ما الأثر،
                وما البديل تحديدًا. لا «جميل، أحسنت».
              </p>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------------ price */}
        <section className="hairline-t">
          <div className="mx-auto max-w-6xl px-5 py-16">
            <p className="overline">الأسعار</p>
            <h2 className="display-2 mt-3">واضحة، ومكتوبة بالكامل</h2>

            <div className="mt-8 grid gap-10 lg:grid-cols-2">
              <div>
                <p className="measure text-[14.5px] leading-[1.85] text-muted">
                  الكريدت عملة إنفاق: تحصل عليه باشتراك أو بحزمة، وتصرفه لفتح تحدٍّ. إنهاء التحدي لا
                  يعيد لك كريدت — يعيد لك الاجتياز. وهذا ما يجعل الحساب قابلًا للتدقيق: كل ما فتحته
                  دفعت ثمنه، وكل ما دفعته تعرف مقابله.
                </p>

                <ul className="mt-7 space-y-3">
                  {INCLUDED.map((item) => (
                    <li key={item.label} className="flex items-start gap-2.5">
                      <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-md bg-success-500/14 text-success-400">
                        {item.icon}
                      </span>
                      <span className="text-[13px] leading-[1.75] text-muted">{item.label}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl bg-accent-wash p-7 ring-1 ring-inset ring-accent/28">
                <p className="overline text-accent-ink">الأكثر اختيارًا</p>
                <p className="title mt-2 text-accent-ink">{PLANS.monthly.title}</p>

                <p className="mt-5 flex items-baseline gap-1.5">
                  <span className="num text-[2.75rem] leading-none font-semibold">
                    {monthly.amount}
                  </span>
                  <span className="text-[13px] text-muted">{monthly.currency}</span>
                  <span className="text-[12.5px] text-subtle">/ شهريًا</span>
                </p>

                <p className="mt-4 flex flex-wrap items-center gap-2 text-[13px] text-credit-400">
                  <Coin className="size-4" />
                  <span className="num font-semibold">{formatNumber(MONTHLY_CREDITS)}</span>
                  كريدت شهريًا — يكفي مسارًا كاملًا
                </p>

                <div className="hairline-t mt-6 space-y-2.5 pt-5">
                  {[
                    'الرصيد غير المستخدم يُرحّل ولا ينتهي',
                    'نقد مكتوب على كل تسليم',
                    'ألغِ في أي وقت — تكمل الشهر المدفوع',
                  ].map((line) => (
                    <p key={line} className="flex items-start gap-2 text-[12.5px] text-muted">
                      <Check className="mt-0.5 size-3.5 shrink-0 text-accent-ink" />
                      {line}
                    </p>
                  ))}
                </div>

                <ButtonLink href="/pricing" variant="accent" block size="md" className="mt-6">
                  كل الخطط والحزم
                </ButtonLink>

                <p className="mt-3 text-center text-[11px] text-subtle">
                  أو ابدأ بالتحدي الأول المجاني — بلا بطاقة
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* -------------------------------------------------------------- cta */}
        <section className="hairline-t">
          <div className="mx-auto max-w-6xl px-5 py-20 text-center">
            <Layers className="mx-auto size-6 text-accent-ink" />
            <h2 className="display-2 mx-auto mt-5 max-w-[26ch]">
              أربعة عشر يومًا من الآن، إما أن لديك عملًا تعرضه أو لا.
            </h2>
            <p className="mx-auto mt-4 max-w-lg text-[14.5px] leading-[1.85] text-muted">
              ابدأ بستين ثانية. لا تسجيل، ولا بطاقة، ولا شيء تخسره غير دقيقة.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <ButtonLink href="/onboarding" size="lg" icon={<Play className="size-4" />}>
                ابدأ مهمة الستين ثانية
              </ButtonLink>
              <ButtonLink href="/pricing" size="lg" variant="outline">
                اطّلع على الأسعار
              </ButtonLink>
            </div>
          </div>
        </section>
      </main>

      <footer className="hairline-t">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 text-[12.5px] text-subtle sm:flex-row">
          <div className="flex items-center gap-2.5">
            <Logo className="size-6 rounded-[7px]" />
            <span>Design OS · استوديو التدريب المهني</span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/pricing" className="transition-colors hover:text-fg">
              الأسعار
            </Link>
            <Link href="/login" className="transition-colors hover:text-fg">
              دخول
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

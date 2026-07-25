import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CaseStudyView, type CaseStudyItem } from '@/components/portfolio/case-study-view';
import { ButtonLink } from '@/components/ui/button';
import { Logo } from '@/components/ui/icons';
import { PrintButton } from '@/components/portfolio/print-button';
import { ThemeToggle } from '@/components/theme';
import { getSupabasePublic } from '@/lib/supabase/public';
import { isSupabaseConfigured } from '@/lib/env';
import type { PublicCaseStudy } from '@/types/database';

/**
 * Public case study — the growth surface.
 *
 * Served through `public.get_public_case_study()`, a SECURITY DEFINER function,
 * so anonymous visitors need no table grants and the learner's raw files and
 * private notes stay unreachable.
 *
 * Rendering: pre-rendered for every published slug at build time, with
 * on-demand rendering for slugs published afterwards. Uses the cookie-less
 * client so nothing here opts the route into dynamic rendering.
 */

export const revalidate = 300;

export async function generateStaticParams() {
  const supabase = getSupabasePublic();
  if (!supabase) return [];

  const { data } = await supabase.from('portfolios').select('slug').eq('is_public', true).limit(500);

  return (data ?? []).map((row) => ({ slug: row.slug }));
}

async function loadCaseStudy(slug: string): Promise<PublicCaseStudy | null> {
  const supabase = getSupabasePublic();
  if (!supabase) return null;

  const { data, error } = await supabase.rpc('get_public_case_study', { p_slug: slug });
  if (error || !data) return null;
  return data;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const study = await loadCaseStudy(slug);

  if (!study) {
    return { title: 'دراسة حالة', robots: { index: false, follow: false } };
  }

  const author = study.author.full_name ?? 'مصمم Design OS';
  const description =
    study.portfolio.headline ?? `دراسة حالة تصميم بواسطة ${author} — سبرنت Design OS.`;

  return {
    title: `${study.portfolio.title} · ${author}`,
    description,
    alternates: { canonical: `/case/${slug}` },
    openGraph: {
      type: 'article',
      title: study.portfolio.title,
      description,
      locale: 'ar_SA',
      images: [{ url: '/icons/og-card.png', width: 1200, height: 630, alt: study.portfolio.title }],
    },
    twitter: {
      card: 'summary_large_image',
      title: study.portfolio.title,
      description,
      images: ['/icons/og-card.png'],
    },
  };
}

export default async function PublicCaseStudyPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  if (!isSupabaseConfigured) {
    // Nothing to serve without a project — say so rather than 404-ing, since
    // this is a configuration state, not a missing page.
    return <UnconfiguredNotice slug={slug} />;
  }

  const study = await loadCaseStudy(slug);
  if (!study) notFound();

  const items: CaseStudyItem[] = study.items.map((item) => ({
    id: item.id,
    headline: item.headline,
    client_name: item.client_name,
    day_number: item.day_number,
    task_title: item.task_title,
    role_summary: item.role_summary,
    process_notes: item.process_notes,
    outcome_notes: item.outcome_notes,
    cover_path: item.cover_path,
    score: item.score,
    reviewer_notes: item.reviewer_notes,
    submitted_at: item.submitted_at,
  }));

  const sprintTitle = study.items[0]?.sprint_title ?? 'سبرنت Design OS';

  return (
    <div className="min-h-dvh">
      <header className="glass-flat sticky top-0 z-40 border-b border-[var(--hairline)] print:hidden">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-4 px-5">
          <Link href="/" className="flex items-center gap-2.5">
            <Logo className="size-8 rounded-[9px]" />
            <span className="text-[15px] font-semibold tracking-tight">Design OS</span>
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <PrintButton />
          </div>
        </div>
      </header>

      <main id="main" className="px-5 py-10 sm:py-14">
        <CaseStudyView
          data={{
            title: study.portfolio.title,
            headline: study.portfolio.headline,
            bio: study.portfolio.bio,
            authorName: study.author.full_name ?? 'مصمم Design OS',
            authorHandle: study.author.handle,
            authorHeadline: study.author.headline,
            sprintTitle,
            publishedAt: study.portfolio.published_at,
            watermark: study.portfolio.watermark,
            items,
          }}
        />
      </main>

      <footer className="hairline-t print:hidden">
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-4 px-5 py-10 text-center">
          <p className="text-[13.5px] leading-6 text-muted">
            أُنتجت هذه الدراسة داخل سبرنت من ١٤ يومًا ببريفات عميل ومواعيد تسليم حقيقية.
          </p>
          <ButtonLink href="/onboarding" size="md">
            جرّب مهمة الـ ٦٠ ثانية
          </ButtonLink>
        </div>
      </footer>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function UnconfiguredNotice({ slug }: { slug: string }) {
  return (
    <div className="grid min-h-dvh place-items-center px-5">
      <div className="max-w-md text-center">
        <Logo className="mx-auto size-11 rounded-xl" />
        <h1 className="mt-6 text-xl font-bold tracking-tight">الروابط العامة غير مُفعّلة</h1>
        <p className="mt-3 text-[13.5px] leading-7 text-muted">
          دراسة الحالة{' '}
          <span dir="ltr" className="num text-fg">
            /case/{slug}
          </span>{' '}
          محفوظة على جهاز صاحبها، لكن هذا الموقع غير مربوط بمشروع Supabase — لذا لا يمكن عرضها
          للزوّار بعد.
        </p>
        <ButtonLink href="/" variant="secondary" className="mt-6">
          الصفحة الرئيسية
        </ButtonLink>
      </div>
    </div>
  );
}

import { Logo } from '@/components/ui/icons';
import { publicStorageUrl } from '@/lib/supabase/public';
import { formatDateFull, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * Case study renderer.
 *
 * One component serves three outputs — the in-app preview, the public share
 * link, and the print/PDF export — so what a learner previews is byte-for-byte
 * what a hiring manager receives. Print behaviour is driven by `data-print`
 * hooks and the `@media print` block in globals.css.
 */

export interface CaseStudyItem {
  id: string;
  headline: string;
  client_name: string | null;
  day_number: number;
  task_title: string;
  role_summary: string | null;
  process_notes: string | null;
  outcome_notes: string | null;
  cover_path: string | null;
  score: number | null;
  reviewer_notes: string | null;
  submitted_at: string | null;
}

export interface CaseStudyData {
  title: string;
  headline: string | null;
  bio: string | null;
  authorName: string;
  authorHandle: string | null;
  authorHeadline: string | null;
  sprintTitle: string;
  publishedAt: string | null;
  watermark: boolean;
  items: CaseStudyItem[];
}

const ACCENTS = ['from-brand-500/25', 'from-info-500/25', 'from-credit-500/25', 'from-success-500/25'];

/** Deterministic generated cover, so an item without imagery is never blank. */
function GeneratedCover({ index, day }: { index: number; day: number }) {
  const accent = ACCENTS[index % ACCENTS.length];
  return (
    <div
      className={cn(
        'dot-bg relative grid aspect-[16/10] place-items-center overflow-hidden rounded-xl bg-gradient-to-bl to-transparent',
        accent,
      )}
    >
      <span className="num text-[clamp(2.5rem,7vw,4rem)] leading-none font-bold text-fg/12">
        {String(day).padStart(2, '0')}
      </span>
    </div>
  );
}

export function CaseStudyView({ data, className }: { data: CaseStudyData; className?: string }) {
  return (
    <article className={cn('mx-auto max-w-3xl', className)} lang="ar" dir="rtl">
      {/* -------------------------------------------------------------- cover */}
      <header data-print="avoid-break" className="hairline-b pb-8">
        <p className="text-[11.5px] font-semibold tracking-wide text-brand-400">
          {data.sprintTitle}
        </p>

        <h1 className="mt-3 text-[clamp(1.75rem,5.5vw,2.75rem)] leading-[1.2] font-bold tracking-tight">
          {data.title}
        </h1>

        {data.headline ? (
          <p className="mt-4 text-[clamp(1rem,2.4vw,1.2rem)] leading-[1.7] text-muted">
            {data.headline}
          </p>
        ) : null}

        <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-full bg-brand-500/15 text-[15px] font-bold text-brand-400">
              {data.authorName.charAt(0)}
            </span>
            <div>
              <p className="text-[13.5px] font-semibold">{data.authorName}</p>
              <p className="mt-0.5 text-[11.5px] text-subtle">
                {data.authorHeadline ?? 'مصمم · Design OS'}
                {data.authorHandle ? (
                  <span dir="ltr" className="ms-2 font-mono">
                    @{data.authorHandle}
                  </span>
                ) : null}
              </p>
            </div>
          </div>

          <dl className="flex flex-wrap gap-x-6 gap-y-2">
            <div>
              <dt className="text-[10.5px] text-subtle">أعمال</dt>
              <dd className="num text-[15px] font-semibold">{formatNumber(data.items.length)}</dd>
            </div>
            {data.publishedAt ? (
              <div>
                <dt className="text-[10.5px] text-subtle">نُشر</dt>
                <dd className="text-[13px] font-medium">{formatDateFull(data.publishedAt)}</dd>
              </div>
            ) : null}
          </dl>
        </div>

        {data.bio ? (
          <p className="mt-6 text-[13.5px] leading-[1.9] text-muted">{data.bio}</p>
        ) : null}
      </header>

      {/* -------------------------------------------------------------- items */}
      {data.items.length === 0 ? (
        <p className="py-16 text-center text-[13.5px] text-subtle">
          لم تُضف أعمال إلى هذه الدراسة بعد.
        </p>
      ) : (
        <div className="divide-y divide-[var(--hairline)]">
          {data.items.map((item, index) => {
            const cover = publicStorageUrl('portfolio-covers', item.cover_path);

            return (
              <section
                key={item.id}
                data-print="avoid-break"
                className="py-10 first:pt-8 last:pb-8"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <p className="flex items-center gap-2.5 text-[11.5px] text-subtle">
                    <span className="num rounded bg-sunken px-1.5 py-0.5 font-semibold text-brand-400">
                      {String(item.day_number).padStart(2, '0')}
                    </span>
                    {item.client_name ? <span>{item.client_name}</span> : null}
                  </p>
                  {item.score != null ? (
                    <p className="text-[11.5px] text-subtle">
                      تقييم <span className="num">{item.score}/100</span>
                    </p>
                  ) : null}
                </div>

                <h2 className="mt-3 text-[clamp(1.15rem,3vw,1.5rem)] leading-tight font-bold tracking-tight">
                  {item.headline}
                </h2>

                <div className="mt-5">
                  {cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={cover}
                      alt={item.headline}
                      loading="lazy"
                      className="w-full rounded-xl object-cover ring-1 ring-inset ring-[var(--hairline)]"
                    />
                  ) : (
                    <GeneratedCover index={index} day={item.day_number} />
                  )}
                </div>

                <dl className="mt-6 space-y-5">
                  {[
                    ['الدور', item.role_summary],
                    ['القرارات', item.process_notes],
                    ['الأثر', item.outcome_notes],
                  ]
                    .filter(([, value]) => Boolean(value))
                    .map(([label, value]) => (
                      <div key={label as string}>
                        <dt className="text-[11px] font-semibold tracking-wide text-brand-400">
                          {label}
                        </dt>
                        <dd className="mt-1.5 text-[13.5px] leading-[1.9] whitespace-pre-line text-muted">
                          {value}
                        </dd>
                      </div>
                    ))}
                </dl>

                {item.reviewer_notes ? (
                  <blockquote className="mt-6 rounded-e-xl border-s-2 border-brand-500/60 bg-brand-500/5 py-3.5 ps-4 pe-3">
                    <p className="text-[10.5px] font-semibold text-brand-400">
                      ملاحظة المديرة الفنية
                    </p>
                    <p className="mt-1.5 text-[13px] leading-[1.85] text-fg/90">
                      {item.reviewer_notes}
                    </p>
                  </blockquote>
                ) : null}
              </section>
            );
          })}
        </div>
      )}

      {/* ---------------------------------------------------------- watermark */}
      {data.watermark ? (
        <footer
          data-print="avoid-break"
          className="hairline-t mt-4 flex flex-wrap items-center justify-between gap-3 py-7"
        >
          <div className="flex items-center gap-2.5">
            <Logo className="size-7 rounded-lg" />
            <div>
              <p className="text-[12px] font-semibold">صُنع في Design OS</p>
              <p className="mt-0.5 text-[10.5px] text-subtle">
                استوديو تدريب مهني · سبرنت ١٤ يومًا ببريفات عميل حقيقية
              </p>
            </div>
          </div>
          <p className="num text-[10.5px] text-subtle" dir="ltr">
            design-os.app
          </p>
        </footer>
      ) : null}
    </article>
  );
}
